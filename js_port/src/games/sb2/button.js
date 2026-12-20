// CButton (src/button.cpp): the game's 40x40 buttons with optional pop-out menus.

import { pt } from '../../core/c.js';
import { PostMessage } from '../../platform/messages.js';
import { ConvLongToPos } from './misc.js';
// @imports-begin
import {
    CHBUTTON, DIMBUTTONX, DIMBUTTONY, SOUND_CLICK, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MOUSEMOVE,
    WM_RBUTTONDOWN, WM_RBUTTONUP,
} from './generated/constants.js';
// @imports-end

export class CButton {
    constructor() {
        // Zero-filled object, then the constructor.
        this.m_pPixmap = null;
        this.m_pSound = null;
        this.m_message = 0;
        this.m_pos = { x: 0, y: 0 };
        this.m_dim = { x: 0, y: 0 };
        this.m_iconMenu = new Int32Array(20);
        this.m_toolTips = new Int32Array(20);
        this.m_type = 0;
        this.m_bEnable = 1;
        this.m_bDemo = 0;
        this.m_bHide = 0;
        this.m_state = 0;
        this.m_mouseState = 0;
        this.m_nbMenu = 0;
        this.m_nbToolTips = 0;
        this.m_selMenu = 0;
        this.m_bMouseDown = 0;
        this.m_bMinimizeRedraw = 0;
        this.m_bRedraw = 0;
    }

    // Crée un nouveau bouton.
    Create(hWnd, pPixmap, pSound, pos, type, bMinimizeRedraw, message) {
        const ttypes = [DIMBUTTONX, DIMBUTTONY];

        if (type < 0 || type > 0) return 0;

        const iconDim = { x: ttypes[type * 2 + 0], y: ttypes[type * 2 + 1] };

        this.m_pPixmap = pPixmap;
        this.m_pSound = pSound;
        this.m_type = type;
        this.m_bMinimizeRedraw = bMinimizeRedraw;
        this.m_bEnable = 1;
        this.m_bDemo = 0;
        this.m_bHide = 0;
        this.m_message = message >>> 0;
        this.m_pos = pt(pos);
        this.m_dim = iconDim;
        this.m_nbMenu = 0;
        this.m_nbToolTips = 0;
        this.m_selMenu = 0;
        this.m_state = 0;
        this.m_mouseState = 0;
        this.m_bMouseDown = 0;
        this.m_bRedraw = 1;
        return 1;
    }

    SetIconMenu(pIcons, nbMenu) {
        for (let i = 0; i < nbMenu; i++) this.m_iconMenu[i] = pIcons[i];
        this.m_nbMenu = nbMenu;
    }

    SetToolTips(pToolTips, nbToolTips) {
        for (let i = 0; i < nbToolTips; i++) this.m_toolTips[i] = pToolTips[i];
        this.m_nbToolTips = nbToolTips;
    }

    // Dessine un bouton dans son état.
    Draw() {
        if (this.m_bMinimizeRedraw && !this.m_bRedraw) return;
        this.m_bRedraw = 0;

        if (this.m_bHide) return;

        if (this.m_bEnable) {   // bouton actif ?
            this.m_pPixmap.DrawIcon(-1, CHBUTTON + this.m_type, this.m_mouseState, this.m_pos);
        } else if (this.m_bDemo) {
            this.m_pPixmap.DrawIcon(-1, CHBUTTON + this.m_type, 5, this.m_pos);
        } else {
            this.m_pPixmap.DrawIcon(-1, CHBUTTON + this.m_type, 4, this.m_pos);
        }

        if (this.m_nbMenu === 0) return;

        let pos = pt(this.m_pos);
        if (this.m_nbMenu > 0 && (this.m_bEnable || this.m_bDemo)) {   // SB2
            this.m_pPixmap.DrawIcon(-1, CHBUTTON + this.m_type, this.m_iconMenu[this.m_selMenu] + 6, pos);
        }

        if (this.m_nbMenu === 1 || !this.m_bEnable || !this.m_bMouseDown) return;

        pos = pt(this.m_pos);
        pos.x += this.m_dim.x + 2;
        for (let i = 0; i < this.m_nbMenu; i++) {
            this.m_pPixmap.DrawIcon(-1, CHBUTTON + this.m_type, i === this.m_selMenu ? 1 : 0, pos);
            this.m_pPixmap.DrawIcon(-1, CHBUTTON + this.m_type, this.m_iconMenu[i] + 6, pos);
            pos.x += this.m_dim.x - 1;
        }
    }

    Redraw() { this.m_bRedraw = 1; }

    GetState() { return this.m_state; }

    SetState(state) {
        if (this.m_state !== state || this.m_mouseState !== state) this.m_bRedraw = 1;
        this.m_state = state;
        this.m_mouseState = state;
    }

    GetMenu() { return this.m_selMenu; }

    SetMenu(menu) {
        if (this.m_selMenu !== menu) this.m_bRedraw = 1;
        this.m_selMenu = menu;
    }

    GetEnable() { return this.m_bEnable; }

    SetEnable(bEnable) {
        if (this.m_bEnable !== bEnable) this.m_bRedraw = 1;
        this.m_bEnable = bEnable;
        if (bEnable) this.m_bDemo = 0;
    }

    SetDemo(bDemo) {
        if (this.m_bDemo !== bDemo) this.m_bRedraw = 1;
        this.m_bDemo = bDemo;
        if (bDemo) this.m_bEnable = 0;
    }

    GetHide() { return this.m_bHide; }

    SetHide(bHide) {
        if (this.m_bHide !== bHide) this.m_bRedraw = 1;
        this.m_bHide = bHide;
    }

    // Traitement d'un événement.
    TreatEvent(message, wParam, lParam) {
        if (this.m_bHide || !this.m_bEnable) return 0;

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
                if (this.MouseUp(pos)) return 0;   // (*) Tous les boutons doivent recevoir l'événement BUTTONUP !
                break;
        }
        return 0;
    }

    // Indique si la souris est sur ce bouton.
    MouseOnButton(pos) { return this.Detect(pos); }

    // Retourne le tooltips pour un bouton, en fonction de la position de la souris.
    GetToolTips(pos) {
        let width = this.m_dim.x;

        if (this.m_bHide || (!this.m_bEnable && !this.m_bDemo)) return -1;
        if (this.m_nbMenu > 1 && this.m_bMouseDown) width += 2 + (this.m_dim.x - 1) * this.m_nbMenu;
        if (pos.x < this.m_pos.x || pos.x > this.m_pos.x + width ||
            pos.y < this.m_pos.y || pos.y > this.m_pos.y + this.m_dim.y) return -1;

        let rank = ((pos.x - (this.m_pos.x + 2 + 1)) / (this.m_dim.x - 1)) | 0;
        if (rank < 0) rank = 0;
        if (this.m_nbMenu > 1 && this.m_bMouseDown) {
            if (rank > this.m_nbToolTips) return -1;
        } else {
            if (rank >= this.m_nbToolTips) return -1;
        }
        if (this.m_nbMenu > 1) {
            if (this.m_bMouseDown && rank > 0) rank--;
            else rank = this.m_selMenu;
        }
        rank = this.m_toolTips[rank];
        if (this.m_bDemo) rank = -rank;
        return rank;
    }

    // Détecte si la souris est dans le bouton.
    Detect(pos) {
        let width = this.m_dim.x;

        if (this.m_bHide || !this.m_bEnable) return 0;

        if (this.m_nbMenu > 1 && this.m_bMouseDown) {   // sous-menu déroulé ?
            width += 2 + (this.m_dim.x - 1) * this.m_nbMenu;
        }

        if (pos.x < this.m_pos.x || pos.x > this.m_pos.x + width ||
            pos.y < this.m_pos.y || pos.y > this.m_pos.y + this.m_dim.y) return 0;
        return 1;
    }

    // Bouton de la souris pressé.
    MouseDown(pos) {
        if (!this.Detect(pos)) return 0;
        this.m_mouseState = 1;
        this.m_bMouseDown = 1;
        this.m_bRedraw = 1;
        this.m_pSound.PlayImage(SOUND_CLICK, pos, -1, 0);
        return 1;
    }

    MouseMove(pos) {
        const iState = this.m_mouseState;
        const iMenu = this.m_selMenu;

        const bDetect = this.Detect(pos);

        if (this.m_bMouseDown) {
            if (bDetect) this.m_mouseState = 1;   // pressé
            else this.m_mouseState = this.m_state;
        } else {
            if (bDetect) this.m_mouseState = this.m_state + 2;   // survollé
            else this.m_mouseState = this.m_state;
        }

        if (this.m_nbMenu > 1 && this.m_bMouseDown && pos.x > this.m_pos.x + this.m_dim.x + 2) {   // dans sous-menu ?
            this.m_selMenu = ((pos.x - (this.m_pos.x + this.m_dim.x + 2)) / (this.m_dim.x - 1)) | 0;
            if (this.m_selMenu >= this.m_nbMenu) this.m_selMenu = this.m_nbMenu - 1;
        }

        if (iState !== this.m_mouseState || iMenu !== this.m_selMenu) this.m_bRedraw = 1;

        return this.m_bMouseDown;
    }

    // Bouton de la souris relâché.
    MouseUp(pos) {
        const bDetect = this.Detect(pos);

        this.m_mouseState = this.m_state;
        this.m_bMouseDown = 0;
        this.m_bRedraw = 1;

        if (!bDetect) return 0;

        if (this.m_message !== 0xffffffff) PostMessage(null, this.m_message, 0, 0);
        return 1;
    }
}
