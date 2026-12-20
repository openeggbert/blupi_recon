// The window's posted-message queue (Win32 PostMessage), as the SDL3 port's compat layer keeps it
// (port/common/compat/src/win32.cpp). The game posts phase changes and button commands to its own
// window; the main loop dispatches them before the timer's WM_UPDATE, as the original message loop
// did. One game runs per page (and per test process), so the queue is module state.

const queue = [];

export function PostMessage(hWnd, message, wParam = 0, lParam = 0) {
    queue.push({ message: message >>> 0, wParam, lParam });
    return 1;
}

/** The oldest posted message, or null. */
export function TakeMessage() {
    return queue.length ? queue.shift() : null;
}

export function PendingMessages() { return queue.length; }

export function ClearMessages() { queue.length = 0; }
