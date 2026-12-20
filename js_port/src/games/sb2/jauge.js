// CJauge (src/jauge.cpp): the energy/power gauges.

import { pt } from '../../core/c.js';
// @imports-begin
import {
    CHBACK, CHJAUGE, DIMJAUGEX, DIMJAUGEY,
} from './generated/constants.js';
// @imports-end

export class CJauge {
    constructor() {
        // Zero-filled object (the port's NewZeroed), then the constructor.
        this.m_pPixmap = null;
        this.m_pSound = null;
        this.m_pos = { x: 0, y: 0 };
        this.m_dim = { x: 0, y: 0 };
        this.m_level = 0;
        this.m_type = 0;
        this.m_bHide = 1;
        this.m_bMinimizeRedraw = 0;
        this.m_bRedraw = 0;
    }

    Create(hWnd, pPixmap, pSound, pos, type, bMinimizeRedraw) {
        this.m_pPixmap = pPixmap;
        this.m_pSound = pSound;
        this.m_type = type;
        this.m_bMinimizeRedraw = bMinimizeRedraw;
        this.m_bHide = 1;
        this.m_pos = pt(pos);
        this.m_dim.x = DIMJAUGEX;
        this.m_dim.y = DIMJAUGEY;
        this.m_level = 0;
        this.m_bRedraw = 1;
        return 1;
    }

    Draw() {
        const rect = { left: 0, top: 0, right: 0, bottom: 0 };

        if (this.m_bMinimizeRedraw && !this.m_bRedraw) return;
        this.m_bRedraw = 0;

        if (this.m_bHide) {   // bouton caché ?
            rect.left = this.m_pos.x;
            rect.right = this.m_pos.x + this.m_dim.x;
            rect.top = this.m_pos.y;
            rect.bottom = this.m_pos.y + this.m_dim.y;
            this.m_pPixmap.DrawPart(-1, CHBACK, this.m_pos, rect, 1);   // dessine le fond
            return;
        }

        const part = ((this.m_level * (DIMJAUGEX - 6 - 4)) / 100) | 0;

        rect.left = 0;
        rect.right = DIMJAUGEX;
        rect.top = DIMJAUGEY * 0;
        rect.bottom = DIMJAUGEY * 1;
        this.m_pPixmap.DrawPart(-1, CHJAUGE, this.m_pos, rect);   // partie noire

        if (part > 0) {
            rect.left = 0;
            rect.right = 6 + part;
            rect.top = DIMJAUGEY * this.m_type;
            rect.bottom = DIMJAUGEY * (this.m_type + 1);
            this.m_pPixmap.DrawPart(-1, CHJAUGE, this.m_pos, rect);   // partie colorée
        }
    }

    Redraw() { this.m_bRedraw = 1; }

    GetLevel() { return this.m_level; }

    SetLevel(level) {
        if (level < 0) level = 0;
        if (level > 100) level = 100;
        if (this.m_level !== level) this.m_bRedraw = 1;
        this.m_level = level;
    }

    GetType() { return this.m_type; }

    SetType(type) {
        if (this.m_type !== type) this.m_bRedraw = 1;
        this.m_type = type;
    }

    GetHide() { return this.m_bHide; }

    SetHide(bHide) {
        if (this.m_bHide !== bHide) this.m_bRedraw = 1;
        this.m_bHide = bHide;
    }

    GetPos() { return pt(this.m_pos); }

    SetRedraw() { this.m_bRedraw = 1; }
}
