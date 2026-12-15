"""One gated process group per operation; fd 3 owns the Core lifetime, fd 4 reports readiness/result."""
import ctypes, json, os, platform, re, select, signal, struct, subprocess, sys, time


SYS_LANDLOCK_CREATE_RULESET = 444
SYS_LANDLOCK_ADD_RULE = 445
SYS_LANDLOCK_RESTRICT_SELF = 446
LANDLOCK_CREATE_RULESET_VERSION = 1 << 0
LANDLOCK_RULE_PATH_BENEATH = 1
LANDLOCK_RULE_NET_PORT = 2
LANDLOCK_ACCESS_FS_EXECUTE = 1 << 0
LANDLOCK_ACCESS_FS_WRITE_FILE = 1 << 1
LANDLOCK_ACCESS_FS_READ_FILE = 1 << 2
LANDLOCK_ACCESS_FS_READ_DIR = 1 << 3
LANDLOCK_ACCESS_FS_REFER = 1 << 13
LANDLOCK_ACCESS_FS_TRUNCATE = 1 << 14
LANDLOCK_ACCESS_NET_CONNECT_TCP = 1 << 1
PR_SET_NO_NEW_PRIVS = 38


class _LandlockRulesetAttrV1(ctypes.Structure):
    _fields_ = [("handled_access_fs", ctypes.c_uint64)]


class _LandlockRulesetAttrV4(ctypes.Structure):
    _fields_ = [
        ("handled_access_fs", ctypes.c_uint64),
        ("handled_access_net", ctypes.c_uint64),
    ]


class _LandlockNetPortAttr(ctypes.Structure):
    _fields_ = [
        ("allowed_access", ctypes.c_uint64),
        ("port", ctypes.c_uint64),
    ]


def _libc():
    libc = ctypes.CDLL(None, use_errno=True)
    libc.syscall.restype = ctypes.c_long
    return libc


def landlock_abi():
    if sys.platform != 'linux':
        return -1
    try:
        libc = _libc()
        abi = libc.syscall(
            ctypes.c_long(SYS_LANDLOCK_CREATE_RULESET),
            ctypes.c_void_p(0),
            ctypes.c_size_t(0),
            ctypes.c_uint32(LANDLOCK_CREATE_RULESET_VERSION),
        )
        return int(abi)
    except Exception:
        return -1


def _add_path_rule(libc, ruleset_fd, target_path, access_mask):
    if not target_path or not os.path.exists(target_path):
        return
    flags = getattr(os, 'O_PATH', os.O_RDONLY) | os.O_CLOEXEC
    fd = os.open(target_path, flags)
    try:
        rule = ctypes.create_string_buffer(struct.pack('<Qi', access_mask, fd), 12)
        rc = libc.syscall(
            ctypes.c_long(SYS_LANDLOCK_ADD_RULE),
            ctypes.c_int(ruleset_fd),
            ctypes.c_int(LANDLOCK_RULE_PATH_BENEATH),
            rule,
            ctypes.c_uint32(0),
        )
        if rc != 0:
            err = ctypes.get_errno()
            raise OSError(err, f'landlock_add_rule failed for {target_path}')
    finally:
        os.close(fd)


def _apply_landlock(sandbox):
    abi = landlock_abi()
    if abi < 1:
        raise RuntimeError('TASK_SANDBOX_UNAVAILABLE')
    libc = _libc()
    handled_fs = (1 << 13) - 1
    if abi >= 2:
        handled_fs |= LANDLOCK_ACCESS_FS_REFER
    if abi >= 3:
        handled_fs |= LANDLOCK_ACCESS_FS_TRUNCATE
    blocked_ports = set(int(p) for p in sandbox.get('blocked_tcp_ports', []))
    use_net = abi >= 4 and len(blocked_ports) > 0
    if use_net:
        attr = _LandlockRulesetAttrV4(
            handled_access_fs=handled_fs,
            handled_access_net=LANDLOCK_ACCESS_NET_CONNECT_TCP,
        )
    else:
        attr = _LandlockRulesetAttrV1(handled_access_fs=handled_fs)
    ruleset_fd = libc.syscall(
        ctypes.c_long(SYS_LANDLOCK_CREATE_RULESET),
        ctypes.byref(attr),
        ctypes.c_size_t(ctypes.sizeof(attr)),
        ctypes.c_uint32(0),
    )
    if ruleset_fd < 0:
        raise RuntimeError('TASK_SANDBOX_UNAVAILABLE')
    try:
        ro_dir_mask = (
            LANDLOCK_ACCESS_FS_EXECUTE
            | LANDLOCK_ACCESS_FS_READ_FILE
            | LANDLOCK_ACCESS_FS_READ_DIR
        ) & handled_fs
        ro_file_mask = (
            LANDLOCK_ACCESS_FS_EXECUTE | LANDLOCK_ACCESS_FS_READ_FILE
        ) & handled_fs
        dev_rw_mask = (
            LANDLOCK_ACCESS_FS_READ_FILE
            | LANDLOCK_ACCESS_FS_WRITE_FILE
            | (LANDLOCK_ACCESS_FS_TRUNCATE if abi >= 3 else 0)
        ) & handled_fs
        for p in sandbox.get('rw_paths', []):
            _add_path_rule(libc, ruleset_fd, p, handled_fs)
        for p in sandbox.get('ro_paths', []):
            _add_path_rule(libc, ruleset_fd, p, ro_dir_mask)
        for p in sandbox.get('ro_files', []):
            _add_path_rule(libc, ruleset_fd, p, ro_file_mask)
        for p in sandbox.get('dev_rw_paths', []):
            _add_path_rule(libc, ruleset_fd, p, dev_rw_mask)
        if use_net:
            for port in (80, 443):
                if port in blocked_ports:
                    continue
                net_rule = _LandlockNetPortAttr(
                    allowed_access=LANDLOCK_ACCESS_NET_CONNECT_TCP,
                    port=port,
                )
                rc = libc.syscall(
                    ctypes.c_long(SYS_LANDLOCK_ADD_RULE),
                    ctypes.c_int(ruleset_fd),
                    ctypes.c_int(LANDLOCK_RULE_NET_PORT),
                    ctypes.byref(net_rule),
                    ctypes.c_uint32(0),
                )
                if rc != 0:
                    raise RuntimeError('TASK_SANDBOX_UNAVAILABLE')
        if libc.prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) != 0:
            raise RuntimeError('TASK_SANDBOX_UNAVAILABLE')
        if (
            libc.syscall(
                ctypes.c_long(SYS_LANDLOCK_RESTRICT_SELF),
                ctypes.c_int(ruleset_fd),
                ctypes.c_uint32(0),
            )
            != 0
        ):
            raise RuntimeError('TASK_SANDBOX_UNAVAILABLE')
    finally:
        os.close(ruleset_fd)


def command(*args):
    return subprocess.check_output(args, text=True, stderr=subprocess.DEVNULL, start_new_session=True).strip()


def host_identity():
    if sys.platform == 'linux':
        with open('/etc/machine-id') as f:
            machine = f.read().strip()
        with open('/proc/sys/kernel/random/boot_id') as f:
            boot = f.read().strip()
    elif sys.platform == 'darwin':
        raw = command('/usr/sbin/ioreg', '-rd1', '-c', 'IOPlatformExpertDevice')
        machine = re.search(r'"IOPlatformUUID" = "([^"]+)"', raw).group(1)
        boot = command('/usr/sbin/sysctl', '-n', 'kern.bootsessionuuid')
    else:
        raise RuntimeError('PROCESS_PLATFORM_UNSUPPORTED')
    return {'machine': machine, 'boot': boot}


def identity(pid):
    row = command('ps', '-p', str(pid), '-o', 'pgid=', '-o', 'lstart=', '-o', 'command=')
    parts = row.split(None, 6)
    if len(parts) != 7:
        raise RuntimeError('PROCESS_IDENTITY_UNAVAILABLE')
    return {'pgid': int(parts[0]), 'start': ' '.join(parts[1:6]), 'command': parts[6]}


def probe(record):
    host = host_identity()
    if host['machine'] != record['machine']:
        return 'UNCONFIRMED'
    if host['boot'] != record['boot']:
        return 'STOPPED'
    try:
        os.killpg(record['pgid'], 0)
    except ProcessLookupError:
        return 'STOPPED'
    except PermissionError:
        return 'UNCONFIRMED'
    try:
        live = identity(record['pid'])
        if (live['pgid'] == record['pgid'] and live['start'] == record['start']
                and ('--run ' + record['token']) in live['command']):
            return 'RUNNING'
    except Exception:
        pass
    return 'UNCONFIRMED'


def report(value):
    try:
        os.write(4, (json.dumps(value) + '\n').encode())
    except BrokenPipeError:
        pass


def members():
    rows = command('ps', '-axo', 'pid=,pgid=,stat=')
    return [int(p) for p, g, state in (line.split() for line in rows.splitlines())
            if int(g) == os.getpgrp() and int(p) != os.getpid() and not state.startswith('Z')]


def _ready_identity():
    # Hints for wrapper_exit_code only. The caller still needs independent launch evidence.
    pid = os.getpid()
    try:
        own = identity(pid)
    except subprocess.CalledProcessError:
        raise SystemExit(81) from None
    except OSError:
        raise SystemExit(82) from None
    except (ValueError, RuntimeError, AttributeError):
        raise SystemExit(83) from None
    try:
        host = host_identity()
    except subprocess.CalledProcessError:
        raise SystemExit(84) from None
    except OSError:
        raise SystemExit(85) from None
    except (ValueError, RuntimeError, AttributeError):
        raise SystemExit(86) from None
    return own, host


def run(token):
    # The wrapper remains the group leader through cleanup. TERM never removes it early.
    stopping = [False]
    signal.signal(signal.SIGTERM, lambda *_: stopping.__setitem__(0, True))
    signal.signal(signal.SIGINT, lambda *_: stopping.__setitem__(0, True))
    own, host = _ready_identity()
    report({'ready': {**host, 'pid': os.getpid(), 'pgid': os.getpgrp(),
                      'start': own['start'], 'token': token}})
    data = b''
    while b'\n' not in data and not stopping[0]:
        ready, _, _ = select.select([3], [], [], .05)
        if ready:
            chunk = os.read(3, 65536)
            if not chunk:
                report({'result': {'not_started': True}})
                return
            data += chunk
    first, _, pending = data.partition(b'\n')
    if stopping[0] or first == b'STOP' or pending:
        # STOP may arrive alone or in the same read as the start frame.
        report({'result': {'not_started': True}})
        return
    request = json.loads(first)
    argv = list(request['argv'])
    sandbox = request.get('sandbox')
    preexec = None
    if not isinstance(sandbox, dict):
        report({'result': {'not_started': True, 'error': 'TASK_SANDBOX_UNAVAILABLE'}})
        return
    if sys.platform == 'darwin':
        if sandbox.get('kind') != 'seatbelt':
            report({'result': {'not_started': True, 'error': 'TASK_SANDBOX_UNAVAILABLE'}})
            return
        binary = sandbox.get('binary') or '/usr/bin/sandbox-exec'
        profile_path = sandbox.get('profile_path')
        if not profile_path or not os.path.isfile(profile_path) or not os.access(binary, os.X_OK):
            report({'result': {'not_started': True, 'error': 'TASK_SANDBOX_UNAVAILABLE'}})
            return
        argv = [binary, '-f', profile_path, *argv]
    elif sys.platform == 'linux':
        if sandbox.get('kind') != 'landlock' or landlock_abi() < 1:
            report({'result': {'not_started': True, 'error': 'TASK_SANDBOX_UNAVAILABLE'}})
            return
        preexec = lambda: _apply_landlock(sandbox)
    else:
        report({'result': {'not_started': True, 'error': 'TASK_SANDBOX_UNAVAILABLE'}})
        return
    # Authorization and process identity are durable before Core sends this message.
    try:
        child = subprocess.Popen(argv, close_fds=True, preexec_fn=preexec)
    except Exception:
        report({'result': {'not_started': True, 'error': 'TASK_SANDBOX_UNAVAILABLE'}})
        return
    while child.poll() is None and not stopping[0]:
        ready, _, _ = select.select([3], [], [], .02)
        if ready:
            # EOF (Core death) or STOP both terminate the owned group.
            os.read(3, 4096)
            stopping[0] = True
    code = child.poll()
    report({'result': {'exit_code': code if code is not None and code >= 0 else None,
                       'signal': -code if code is not None and code < 0 else None}})
    if stopping[0] or members():
        os.killpg(os.getpgrp(), signal.SIGTERM)
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline:
            child.poll()
            if not members():
                return
            time.sleep(.02)
        # Own leader still pins this PGID; kill includes ourselves and every remaining member.
        os.killpg(os.getpgrp(), signal.SIGKILL)


if __name__ == '__main__':
    if sys.argv[1] == '--run':
        run(sys.argv[2])
    else:
        record = json.load(sys.stdin)
        try:
            status = probe(record)
            if sys.argv[1] in ('--term', '--kill') and status == 'RUNNING':
                # Revalidate immediately before sending; POSIX offers no atomic group identity handle.
                os.killpg(record['pgid'], signal.SIGTERM if sys.argv[1] == '--term' else signal.SIGKILL)
            print(json.dumps({'status': status}))
        except ProcessLookupError:
            print(json.dumps({'status': 'STOPPED'}))
        except Exception:
            print(json.dumps({'status': 'UNCONFIRMED'}))
