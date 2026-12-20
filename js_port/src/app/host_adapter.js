// Host events to the game's window messages: the SDL3 port's TranslateHostEvent
// (port/common/app/launcher.cpp), shared by both games (they use the same message numbers).

const WM_CLOSE = 0x0010, WM_ACTIVATEAPP = 0x001c, WM_NCMOUSEMOVE = 0x00a0;
const WM_KEYDOWN = 0x0100, WM_KEYUP = 0x0101, WM_CHAR = 0x0102;
const WM_MOUSEMOVE = 0x0200, WM_LBUTTONDOWN = 0x0201, WM_LBUTTONUP = 0x0202, WM_RBUTTONDOWN = 0x0204, WM_RBUTTONUP = 0x0205;
const VK_BACK = 0x08, VK_TAB = 0x09, VK_RETURN = 0x0d, VK_ESCAPE = 0x1b;

const makeLParam = (x, y) => ((x & 0xffff) | ((y & 0xffff) << 16)) | 0;

/**
 * windowProc(message, wParam, lParam): the game's. port: optional port screens that see input first
 * ({key(message, wParam), mouse(message, keys, lParam), wideMouse(message, keys, x, y), paste(text)}), each returning true when it
 * took the event.
 */
export function translateHostEvent(e, windowProc, port = null) {
    switch (e.type) {
        case 'quit':
            windowProc(WM_CLOSE, 0, 0);
            break;
        case 'focus':
            windowProc(WM_ACTIVATEAPP, e.on ? 1 : 0, 0);
            break;
        case 'keydown':
            if (port && port.key && port.key(WM_KEYDOWN, e.vk)) break;
            windowProc(WM_KEYDOWN, e.vk, 1 | (e.repeat ? 1 << 30 : 0));
            // TranslateMessage: the control characters that become WM_CHAR.
            if (e.vk === VK_BACK || e.vk === VK_RETURN || e.vk === VK_ESCAPE || e.vk === VK_TAB) windowProc(WM_CHAR, e.vk, 1);
            break;
        case 'keyup':
            if (port && port.key && port.key(WM_KEYUP, e.vk)) break;
            windowProc(WM_KEYUP, e.vk, (1 | (1 << 30) | (1 << 31)) | 0);
            break;
        case 'text':
            if (port && port.key && port.key(WM_CHAR, e.ch)) break;
            windowProc(WM_CHAR, e.ch, 1);
            break;
        case 'paste':
            if (port && port.paste) port.paste(e.text);
            break;
        case 'mouse': {
            let message = WM_MOUSEMOVE;
            if (e.kind === 'down') message = e.button === 1 ? WM_LBUTTONDOWN : WM_RBUTTONDOWN;
            if (e.kind === 'up') message = e.button === 1 ? WM_LBUTTONUP : WM_RBUTTONUP;
            const keys = (e.left ? 1 : 0) | (e.right ? 2 : 0);
            // The wide editor takes the mouse anywhere in the view (app/wide_editor.js).
            if (port && port.wideMouse && port.wideMouse(message, keys, e.x, e.y)) break;
            if (!e.inside) {
                if (message === WM_MOUSEMOVE) windowProc(WM_NCMOUSEMOVE, 0, 0);
                break;
            }
            const lParam = makeLParam(e.x, e.y);
            if (port && port.mouse && port.mouse(message, keys, lParam)) break;
            windowProc(message, keys, lParam);
            break;
        }
        default:
            break;
    }
}
