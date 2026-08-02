import os
import sys
from unittest.mock import MagicMock

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../src')))
import main as embed_main

def test_main_startup_shutdown(mocker):
    proc_mock = mocker.patch('main.multiprocessing.Process')
    inf_proc = MagicMock()
    poll_proc = MagicMock()
    api_proc = MagicMock()
    
    inf_proc.is_alive.return_value = True
    poll_proc.is_alive.return_value = True
    api_proc.is_alive.return_value = True
    
    proc_mock.side_effect = [inf_proc, poll_proc, api_proc]
    
    mocker.patch('main.time.sleep', side_effect=KeyboardInterrupt)
    
    # Simulate a real shutdown: after join() the process is no longer alive,
    # so terminate is called exactly once per process.
    for proc in (inf_proc, poll_proc, api_proc):
        proc.join.side_effect = (
            lambda *a, p=proc, **kw: p.is_alive.__setattr__("return_value", False)
        )
    
    event_mock = mocker.patch('main.multiprocessing.Event')
    ready_evt = MagicMock()
    ready_evt.wait.return_value = True
    shutdown_evt = MagicMock()
    shutdown_evt.is_set.return_value = False
    
    event_mock.side_effect = [shutdown_evt, ready_evt]
    
    embed_main.main()
    
    inf_proc.start.assert_called_once()
    poll_proc.start.assert_called_once()
    api_proc.start.assert_called_once()
    
    shutdown_evt.set.assert_called_once()
    api_proc.terminate.assert_called_once()
    inf_proc.join.assert_called_once()

def test_main_inference_fails_to_bind(mocker):
    proc_mock = mocker.patch('main.multiprocessing.Process')
    inf_proc = MagicMock()
    proc_mock.return_value = inf_proc
    
    event_mock = mocker.patch('main.multiprocessing.Event')
    ready_evt = MagicMock()
    ready_evt.wait.return_value = False
    shutdown_evt = MagicMock()
    
    event_mock.side_effect = [shutdown_evt, ready_evt]
    
    mocker.patch('main.sys.exit', side_effect=SystemExit)
    
    try:
        embed_main.main()
    except SystemExit:
        pass
        
    inf_proc.terminate.assert_called_once()
    shutdown_evt.set.assert_called_once()
