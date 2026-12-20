// CMenu (src/menu.cpp), the Planet Blupi pop-up action menu. Speedy Blupi 1 never creates one:
// CEvent only calls TreatEvent (which then does nothing) and Delete.

import { pt } from '../../core/c.js';
import { PostMessage } from '../../platform/messages.js';
import { ConvLongToPos, LoadString } from './misc.js';
import { DrawText, GetTextWidth } from './text.js';
// @imports-begin
import {
    CHBUTTON, DIMBUTTONX, DIMBUTTONY, DIMDRAWX, DIMDRAWY, DIMTEXTY, ERROR_TOURISOL, FONTRED,
    FONTWHITE, MAXBUTTON, POSDRAWX, POSDRAWY, TX_ACTION_GO, TX_ERROR_MISC, WM_BUTTON0,
    WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MOUSEMOVE, WM_RBUTTONDOWN, WM_RBUTTONUP,
} from './generated/constants.js';
import {
    table_button_icon,
} from './generated/tables.js';
// @imports-end

function GetText(rank, lgBuffer) { return LoadString(TX_ACTION_GO + rank, lgBuffer); }
function GetErr(rank, lgBuffer) { return LoadString(TX_ERROR_MISC + rank, lgBuffer); }

export class CMenu {
    constructor() {
        this.m_pPixmap = null;
        this.m_pSound = null;
        this.m_pos = { x: 0, y: 0 };
        this.m_dim = { x: 0, y: 0 };
        this.m_nbCel = { x: 0, y: 0 };
        this.m_perso = 0;
        this.m_buttons = new Int32Array(MAXBUTTON);
        this.m_errors = new Int32Array(MAXBUTTON);
        this.m_messages = new Uint32Array(MAXBUTTON);
        this.m_mousePos = { x: 0, y: 0 };
        this.m_nbButtons = 0;
        this.m_selRank = -1;
    }

    Create(hWnd, pPixmap, pSound, pos, nb, pButtons, pErrors, perso) {
        pos = pt(pos);
        pos.x -= (DIMBUTTONX / 2) | 0;
        pos.y -= (DIMBUTTONY / 2) | 0;

        this.m_pPixmap = pPixmap;
        this.m_pSound = pSound;
        this.m_nbButtons = nb;
        this.m_pos = pt(pos);
        this.m_perso = perso;

        this.Update(nb, pButtons, pErrors);

        if (this.m_pos.x < POSDRAWX) this.m_pos.x = POSDRAWX;
        if (this.m_pos.y < POSDRAWY) this.m_pos.y = POSDRAWY;
        if (this.m_pos.x > POSDRAWX + DIMDRAWX - 2 - this.m_dim.x) this.m_pos.x = POSDRAWX + DIMDRAWX - 2 - this.m_dim.x;
        if (this.m_pos.y > POSDRAWY + DIMDRAWY - 2 - this.m_dim.y) this.m_pos.y = POSDRAWY + DIMDRAWY - 2 - this.m_dim.y;

        if (this.m_pos.x !== pos.x || this.m_pos.y !== pos.y) {
            pos = pt(this.m_pos);
            pos.x += (DIMBUTTONX / 2) | 0;
            pos.y += (DIMBUTTONY / 2) | 0;
            // ClientToScreen + SetCursorPos: the port moves no host pointer.
        }

        this.m_selRank = this.Detect(pos);
        return 1;
    }

    Update(nb, pButtons, pErrors) {
        this.m_nbButtons = nb;
        this.m_nbCel.x = nb < 5 ? 1 : 2;
        this.m_nbCel.y = ((nb + this.m_nbCel.x - 1) / this.m_nbCel.x) | 0;
        this.m_dim.x = (DIMBUTTONX + MARGMENU) * this.m_nbCel.x;
        this.m_dim.y = (DIMBUTTONY + MARGMENU) * this.m_nbCel.y;
        for (let i = 0; i < nb; i++) {
            this.m_buttons[i] = pButtons[i];
            this.m_errors[i] = pErrors[i];
        }
    }

    Delete() {
        this.m_nbButtons = 0;
        this.m_selRank = -1;
    }

    Draw() {
        if (this.m_nbButtons === 0) return;

        const oldClip = this.m_pPixmap.GetClipping();
        this.m_pPixmap.SetClipping({ left: POSDRAWX, top: POSDRAWY, right: POSDRAWX + DIMDRAWX, bottom: POSDRAWY + DIMDRAWY });

        const pos = { x: 0, y: 0 };
        for (let i = 0; i < this.m_nbButtons; i++) {
            pos.x = this.m_pos.x + (((i / this.m_nbCel.y) | 0) * (DIMBUTTONX + MARGMENU));
            pos.y = this.m_pos.y + ((i % this.m_nbCel.y) * (DIMBUTTONY + MARGMENU));

            let state = i === this.m_selRank ? 2 : 0;   // hilite / release
            if (this.m_errors[i] !== 0 && this.m_errors[i] !== ERROR_TOURISOL && this.m_errors[i] < 100) state = 4;   // disable
            this.m_pPixmap.DrawIcon(-1, CHBUTTON, state, pos);

            let icon = table_button_icon[this.m_buttons[i]];
            if (this.m_perso === 8) {   // disciple ?
                if (icon === 30) icon = 88;   // prend
                if (icon === 31) icon = 89;   // dépose
            }
            this.m_pPixmap.DrawIcon(-1, CHBUTTON, icon + 6, pos);
        }

        // Affiche le texte d'aide.
        if (this.m_selRank !== -1) {
            const i = this.m_selRank;
            let text;
            pos.y = this.m_pos.y + ((i % this.m_nbCel.y) * (DIMBUTTONY + MARGMENU));
            if (this.m_errors[i] === 0) pos.y += ((DIMBUTTONY - DIMTEXTY) / 2) | 0;
            else pos.y += ((DIMBUTTONY - DIMTEXTY * 2) / 2) | 0;

            if (this.m_errors[i] >= 100) {   // no ressource au lieu erreur ?
                text = LoadString(this.m_errors[i], 50);
                const nl = text.indexOf('\n');
                if (nl >= 0) text = text.slice(0, nl);
            } else {
                text = GetText(this.m_buttons[i], 50);
            }

            if (this.m_nbCel.x > 1 && i < this.m_nbCel.y) pos.x = this.m_pos.x - 4 - GetTextWidth(text);   // texte à gauche
            else pos.x = this.m_pos.x + this.m_dim.x + 4;   // texte à droite

            DrawText(this.m_pPixmap, pos, text, FONTWHITE);

            if (this.m_errors[i] !== 0) {
                if (this.m_errors[i] >= 100) {
                    text = LoadString(this.m_errors[i], 50);
                    const nl = text.indexOf('\n');
                    if (nl >= 0) text = text.slice(nl + 1);
                } else {
                    text = GetErr(this.m_errors[i] - 1, 50);   // impossible ici
                }

                if (this.m_nbCel.x > 1 && i < this.m_nbCel.y) pos.x = this.m_pos.x - 4 - GetTextWidth(text);
                else pos.x = this.m_pos.x + this.m_dim.x + 4;

                pos.y += DIMTEXTY;
                DrawText(this.m_pPixmap, pos, text, this.m_errors[i] >= 100 ? FONTWHITE : FONTRED);
            }
        }

        this.m_pPixmap.SetClipping(oldClip);
    }

    GetSel() {
        if (this.m_selRank === -1) return -1;
        return this.m_buttons[this.m_selRank];
    }

    GetRank() { return this.m_selRank; }

    IsError() {
        if (this.m_selRank === -1) return 1;
        if (this.m_errors[this.m_selRank] !== 0 && this.m_errors[this.m_selRank] < 100) return 1;
        return 0;
    }

    IsExist() { return this.m_nbButtons === 0 ? 0 : 1; }

    TreatEvent(message, wParam, lParam) {
        if (this.m_nbButtons === 0) return 0;
        const pos = ConvLongToPos(lParam);
        switch (message) {
            case WM_LBUTTONDOWN:
            case WM_RBUTTONDOWN:
                if (this.MouseDown(pos)) return 1;
                break;
            case WM_MOUSEMOVE:
                if (this.MouseMove(pos)) return 1;
                break;
            case WM_LBUTTONUP:
            case WM_RBUTTONUP:
                if (this.MouseUp(pos)) return 1;
                break;
        }
        return 0;
    }

    Detect(pos) {
        if (pos.x < this.m_pos.x || pos.x > this.m_pos.x + this.m_dim.x ||
            pos.y < this.m_pos.y || pos.y > this.m_pos.y + this.m_dim.y) return -1;
        let rank = ((pos.y - this.m_pos.y) / (DIMBUTTONY + MARGMENU)) | 0;
        rank += (((pos.x - this.m_pos.x) / (DIMBUTTONX + MARGMENU)) | 0) * this.m_nbCel.y;
        if (rank >= this.m_nbButtons) return -1;
        return rank;
    }

    MouseDown(pos) { return 0; }

    MouseMove(pos) {
        this.m_mousePos = pt(pos);
        this.m_selRank = this.Detect(pos);
        if (pos.x < this.m_pos.x - (DIMBUTTONX + MARGMENU) ||
            pos.x > this.m_pos.x + this.m_dim.x + (DIMBUTTONX + MARGMENU) ||
            pos.y < this.m_pos.y - (DIMBUTTONY + MARGMENU) ||
            pos.y > this.m_pos.y + this.m_dim.y + (DIMBUTTONY + MARGMENU)) {
            this.Delete();   // enlève le menu si souris trop loin !
        }
        return 0;
    }

    MouseUp(pos) {
        this.m_mousePos = pt(pos);
        this.m_selRank = this.Detect(pos);
        return 0;
    }

    Message() {
        if (this.m_selRank !== -1) PostMessage(null, WM_BUTTON0 + this.m_selRank, 0, 0);
    }
}
