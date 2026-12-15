"""Run only the launch identity helper with synthetic dependencies in one interpreter."""
import ast
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
import subprocess
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, call


SOURCE = Path(__file__).resolve().parents[3] / 'src/pi_secretary/src/process-runner.py'
tree = ast.parse(SOURCE.read_text(encoding='utf-8'), filename=str(SOURCE))
helper, = [node for node in tree.body
           if isinstance(node, ast.FunctionDef) and node.name == '_ready_identity']
code = compile(ast.Module(body=[helper], type_ignores=[]), str(SOURCE), 'exec')


class PreReadyIdentity(unittest.TestCase):
    def setUp(self):
        self.calls = Mock()
        self.calls.getpid.return_value = 4123
        self.calls.identity.return_value = {'start': 'fixture-start'}
        self.calls.host_identity.return_value = {'machine': 'fixture-host', 'boot': 'fixture-boot'}
        scope = {
            'os': SimpleNamespace(getpid=self.calls.getpid),
            'subprocess': SimpleNamespace(CalledProcessError=subprocess.CalledProcessError),
            'identity': self.calls.identity,
            'host_identity': self.calls.host_identity,
        }
        exec(code, scope)
        self.lookup = scope['_ready_identity']

    def invoke(self, stage=None, error=None):
        self.calls.reset_mock(side_effect=True)
        expected = [call.getpid(), call.identity(4123)]
        if stage != 'identity':
            expected.append(call.host_identity())
        if stage:
            getattr(self.calls, stage).side_effect = error
        out, err = StringIO(), StringIO()
        try:
            with redirect_stdout(out), redirect_stderr(err):
                return self.lookup()
        finally:
            self.assertEqual(self.calls.mock_calls, expected)
            self.assertEqual((out.getvalue(), err.getvalue()), ('', ''))

    def test_success(self):
        own, host = self.invoke()
        self.assertIs(own, self.calls.identity.return_value)
        self.assertIs(host, self.calls.host_identity.return_value)

    def test_stage_codes(self):
        for stage, base in [('identity', 81), ('host_identity', 84)]:
            for offset, error in [
                (0, subprocess.CalledProcessError(17, 'fixture-command', stderr=b'fixture-error')),
                (1, OSError('fixture-path')),
                (2, ValueError('fixture-data')),
                (2, RuntimeError('fixture-state')),
                (2, AttributeError('fixture-field')),
            ]:
                with self.subTest(stage=stage, error=type(error).__name__):
                    with self.assertRaises(SystemExit) as caught:
                        self.invoke(stage, error)
                    failure = caught.exception
                    self.assertIs(type(failure.code), int)
                    self.assertEqual(failure.args, (base + offset,))
                    self.assertIs(failure.__suppress_context__, True)
                    self.assertIsNone(failure.__cause__)

    def test_unmapped_errors_propagate(self):
        for stage in ('identity', 'host_identity'):
            with self.subTest(stage=stage):
                error = KeyError('fixture-unknown')
                with self.assertRaises(KeyError) as caught:
                    self.invoke(stage, error)
                self.assertIs(caught.exception, error)


if __name__ == '__main__':
    unittest.main()
