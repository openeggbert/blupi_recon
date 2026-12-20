// The structures of src/decor.h with their historical layouts (tests/test_layout.cpp of the SDL3
// port asserts the same sizes: DescFile 868, MoveObject 48, DescGameFile 54416).

import { defineStruct, SPOINT } from '../../core/struct.js';

export const MoveObject = defineStruct('MoveObject', [
    ['type', 'i16'], ['stepAdvance', 'i16'], ['stepRecede', 'i16'], ['timeStopStart', 'i16'],
    ['timeStopEnd', 'i16'], ['unknown1', 'i16'],
    ['posStart', SPOINT], ['posEnd', SPOINT], ['posCurrent', SPOINT],
    ['step', 'i16'], ['time', 'i16'], ['phase', 'i16'], ['channel', 'i16'], ['icon', 'i16'], ['unknown2', 'i16'],
]);

export const NetMessage = defineStruct('NetMessage', [
    ['type', 'i8'], ['data1', 'i8'],
    ['data2|posX', 'i16'],
    ['data3|posY', 'i16'],
    ['data4|moveObjectType|soundChannel|ascenseurRank|cloudTeam|decorIcon', 'i16'],
]);

export const MAXMESSAGEPERPACKET = 5;

export const NetPacket = defineStruct('NetPacket', [
    ['size', 'i8'], ['type', 'i8'],
    ['data1|bPause|nbVies|keyPress', 'i16'],
    ['time', 'i32'],
    ['blupiPosX', 'i16'], ['blupiPosY', 'i16'], ['blupiIcon', 'i16'], ['blupiSec', 'i16'],
    ['blupiChannel', 'i8'], ['blupiTransport', 'i8'], ['flag', 'i8'], ['nbMessages', 'i8'],
    ['messages', NetMessage, MAXMESSAGEPERPACKET],
]);

export const DescFile = defineStruct('DescFile', [
    ['majRev', 'i16'], ['minRev', 'i16'], ['reserve1', 'i32', 50],
    ['posDecor', SPOINT], ['dimDecor', SPOINT],
    ['world', 'i16'], ['music', 'i16'], ['region', 'i16'], ['reserve2', 'i16', 51],
    ['blupiPos', SPOINT, 4], ['blupiDir', 'i32', 4], ['name', 'str', 100], ['reserve3', 'i16', 196],
]);

const MAXCELX = 100, MAXCELY = 100, MAXMOVEOBJECT = 200, MAXFIFOPOS = 10, MAXTEAM = 4, TRAJBYTEX = 13;

export const DescGameFile = defineStruct('DescGameFile', [
    ['lg', 'i32'], ['majRev', 'i32'], ['minRev', 'i32'], ['reseve1', 'i32', 50],
    ['decor', 'i16', [MAXCELX, MAXCELY]], ['bigDecor', 'i16', [MAXCELX, MAXCELY]],
    ['balleTraj', 'u8', [TRAJBYTEX, MAXCELY]], ['moveTraj', 'u8', [TRAJBYTEX, MAXCELY]],
    ['moveObject', MoveObject, MAXMOVEOBJECT],
    ['reseve2', 'i16', 100],
    ['posDecor', SPOINT], ['dimDecor', SPOINT],
    ['phase', 'i32'], ['term', 'i32'], ['music', 'i32'], ['region', 'i32'], ['time', 'i32'],
    ['missionTitle', 'u8', 100],
    ['reseve3', 'i16', 100],
    ['nbRankCaisse', 'i32'], ['rankCaisse', 'i32', MAXMOVEOBJECT], ['nbLinkCaisse', 'i32'], ['linkCaisse', 'i32', MAXMOVEOBJECT],
    ['reseve4', 'i16', 100],
    ['blupiPos', SPOINT], ['blupiValidPos', SPOINT], ['blupiAction', 'i32'], ['blupiDir', 'i32'], ['blupiPhase', 'i32'],
    ['blupiVitesse', SPOINT], ['blupiIcon', 'i32'], ['blupiSec', 'i32'], ['blupiChannel', 'i32'], ['blupiVector', SPOINT],
    ['blupiTransport', 'i32'], ['blupiFocus', 'i32'], ['blupiAir', 'i32'], ['blupiHelico', 'i32'], ['blupiJeep', 'i32'],
    ['blupiTank', 'i32'], ['blupiSkate', 'i32'], ['blupiNage', 'i32'], ['blupiSurf', 'i32'], ['blupiVent', 'i32'],
    ['blupiSuspend', 'i32'], ['blupiJumpAie', 'i32'], ['blupiShield', 'i32'], ['blupiPower', 'i32'], ['blupiCloud', 'i32'],
    ['blupiHide', 'i32'], ['blupiPosHelico', SPOINT], ['blupiPosMagic', SPOINT], ['blupiRestart', 'i32'], ['blupiFront', 'i32'],
    ['blupiBullet', 'i32'], ['blupiCle', 'i32'], ['blupiPerso', 'i32'], ['blupiNoBarre', 'i32'], ['blupiTimeShield', 'i32'], ['blupiTimeFire', 'i32'],
    ['blupiTimeOuf', 'i32'], ['blupiActionOuf', 'i32'], ['blupiFifoNb', 'i32'], ['blupiFifoPos', SPOINT, MAXFIFOPOS],
    ['blupiInvert', 'i32'], ['blupiBalloon', 'i32'], ['blupiOver', 'i32'], ['blupiEcrase', 'i32'],
    ['blupiTimeNoAsc', 'i32'], ['blupiDynamite', 'i32'],
    ['reseve5', 'i16', 82],
    ['blupiStartPos', SPOINT, MAXTEAM], ['blupiStartDir', 'i32', MAXTEAM],
    ['reseve6', 'i16', 100],
    ['jaugeHide', 'i32', 2], ['jaugeType', 'i32', 2], ['jaugeLevel', 'i32', 2], ['blupiLevel', 'i32'], ['energyUnused', 'i32'],
    ['reseve7', 'i16', 100],
    ['playHelicoHigh', 'i32'], ['playHelicoLow', 'i32'], ['playJeepHigh', 'i32'], ['playJeepLow', 'i32'],
    ['reseve8', 'i16', 100],
    ['bFoundCle', 'i32'], ['bPrivate', 'i32'], ['bCheatDoors', 'i32'], ['bSuperBlupi', 'i32'], ['bDrawSecret', 'i32'],
    ['bJoystick', 'i32'], ['bDemoPlay', 'i32'], ['mission', 'i32'], ['doors', 'u8', 200], ['nbVies', 'i32'],
    ['nbTresor', 'i32'], ['totalTresor', 'i32'], ['goalPhase', 'i32'],
    ['reseve9', 'i16', 100],
    ['scrollFollow', 'i32'], ['scrollPoint', SPOINT], ['scrollAdd', SPOINT],
    ['reseve10', 'i16', 100],
    ['voyageIcon', 'i32'], ['voyageChannel', 'i32'], ['voyagePhase', 'i32'], ['voyageTotal', 'i32'],
    ['voyageStart', SPOINT], ['voyageEnd', SPOINT],
    ['reseve11', 'i16', 100],
    ['decorAction', 'i32'], ['decorPhase', 'i32'],
    ['reseve12', 'i16', 100],
]);
