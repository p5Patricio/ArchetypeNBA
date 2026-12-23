"""Opt out of Windows power throttling.

Windows treats processes without a window as background work and may keep them on the efficiency cores, about three
times slower on the production PC. Children do not inherit the opt-out, so each Python process needs its own.
"""
import os

_CURRENT_PROCESS = -1  # pseudo handle


def use_full_speed(handle: int = _CURRENT_PROCESS) -> None:
    """Request normal execution speed for a process. No-op outside Windows; a failure only costs speed."""
    if os.name != "nt":
        return
    import ctypes
    from ctypes import wintypes

    class PowerThrottlingState(ctypes.Structure):
        _fields_ = [("Version", wintypes.ULONG), ("ControlMask", wintypes.ULONG), ("StateMask", wintypes.ULONG)]

    process_power_throttling, execution_speed = 4, 1
    state = PowerThrottlingState(1, execution_speed, 0)
    set_information = ctypes.WinDLL("kernel32").SetProcessInformation
    set_information.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    set_information(handle, process_power_throttling, ctypes.byref(state), ctypes.sizeof(state))
