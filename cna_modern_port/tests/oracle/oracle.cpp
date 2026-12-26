#undef rand       // The forced headers of the historical code redirect it.
#undef srand
#include "def.h"
#include "decor.h"
#include "misc.h"
#include "game/member_access.h"
#include "impl.h"
#include "recorder.h"

#include <cstring>
#include <new>

#ifdef ORACLE_SB1
#define ONLY_IN_SB2(X)
#else
#define ONLY_IN_SB2(X) X(m_balleTraj) X(m_moveTraj) X(m_blupiTimeNoAsc) X(m_blupiOver) X(m_blupiInvert) X(m_blupiEcrase) X(m_blupiDynamite) X(m_blupiCle) X(m_blupiBalloon)
#endif
#define PARTS(X) ONLY_IN_SB2(X) \
	X(m_decor) X(m_bigDecor) X(m_moveObject) X(m_keyPress) X(m_lastKeyPress) X(m_posDecor) X(m_dimDecor) \
	X(m_phase) X(m_term) X(m_music) X(m_region) X(m_time) X(m_missionTitle) X(m_bPause) X(m_nbRankCaisse) X(m_rankCaisse) X(m_nbLinkCaisse) X(m_linkCaisse) \
	X(m_blupiPos) X(m_blupiValidPos) X(m_blupiAction) X(m_blupiDir) X(m_blupiPhase) X(m_blupiVitesse) X(m_blupiIcon) X(m_blupiChannel) X(m_blupiVector) \
	X(m_blupiTransport) X(m_blupiFocus) X(m_blupiAir) X(m_blupiHelico) X(m_blupiJeep) X(m_blupiTank) X(m_blupiSkate) X(m_blupiNage) X(m_blupiSurf) \
	X(m_blupiVent) X(m_blupiSuspend) X(m_blupiJumpAie) X(m_blupiShield) X(m_blupiPower) X(m_blupiCloud) X(m_blupiHide) \
	X(m_blupiPosHelico) X(m_blupiPosMagic) X(m_blupiRestart) X(m_blupiFront) X(m_blupiBullet) X(m_blupiPerso) \
	X(m_blupiNoBarre) X(m_blupiTimeShield) X(m_blupiTimeFire) X(m_blupiTimeMockery) X(m_blupiTimeOuf) X(m_blupiActionOuf) X(m_blupiFifoNb) \
	X(m_blupiFifoPos) X(m_blupiStartPos) X(m_blupiStartDir) X(m_blupiLevel) X(m_jauges) X(m_bHelicoMarch) X(m_bHelicoStop) X(m_bJeepMarch) X(m_bJeepStop) \
	X(m_bFoundCle) X(m_bPrivate) X(m_mission) X(m_doors) X(m_nbVies) X(m_nbTresor) X(m_totalTresor) X(m_goalPhase) X(m_scrollPoint) X(m_scrollAdd) \
	X(m_voyageIcon) X(m_voyageChannel) X(m_voyagePhase) X(m_voyageTotal) X(m_voyageStart) X(m_voyageEnd) X(m_decorAction) X(m_decorPhase) X(m_netMessageIndex1) \
	X(m_netBlupiPos) X(m_netBlupiIcon) X(m_netBlupiSec) X(m_netBlupiTransport) X(m_netTransports) X(m_netTimes) X(m_netPrevTimes) X(m_netTimeSincePacket) X(m_netVitesses) \
	X(m_notifText) X(m_pNetwork)
BLUPI_MEMBER_ACCESS(Decor, CDecor, PARTS)
#define NETWORK_PARTS(X) X(m_bHost)
BLUPI_MEMBER_ACCESS(Network, CNetwork, NETWORK_PARTS)

// Everything the original did not set was zero: fresh memory from the system.
void* Oracle::Impl::operator new(std::size_t size) { return calloc(1, size); }
void Oracle::Impl::operator delete(void* p) { free(p); }

Oracle::Oracle() : impl_((g_recorder = {}, new Impl)) { InitRandom(); }
Oracle::~Oracle() = default;
void Oracle::set_folder(const std::string& data) { g_recorder.folder = data; }

std::vector<std::uint8_t> Oracle::written(const std::string& name) const
{
	const auto it = g_recorder.files.find(name);
	return it == g_recorder.files.end() ? std::vector<std::uint8_t>{} : it->second;
}
void Oracle::provide(const std::string& name, std::vector<std::uint8_t> bytes) { g_recorder.files[name] = std::move(bytes); }

static int phase_number(Oracle::Phase p)
{
	return p == Oracle::Phase::Play ? WM_PHASE_PLAY : p == Oracle::Phase::PlayTest ? WM_PHASE_PLAYTEST : WM_PHASE_BUILD;
}

// As CEvent::ChangePhase and CEvent::DemoPlayStart do it.
bool Oracle::start(int mission, bool custom, Phase phase)
{
	CDecor& d = *impl_->decor;
	d.InitGamer();
	if (!d.Read(1, mission, custom)) return false;
	d.AdaptDoors(custom, mission);
	if (phase == Phase::Build) d.BuildPrepare();
	else d.PlayPrepare(phase == Phase::PlayTest);
	d.*Decor::m_blupiTransport = -1;                    // Never set before the first tick.
	d.ChangePhase(phase_number(phase));
	d.KeyChange(0);
	InitRandom();
	if (phase != Phase::Build) d.SetTime(0);
	return true;
}

void Oracle::set_keys(int keys) { impl_->decor->KeyChange(keys); }
void Oracle::step() { impl_->decor->MoveStep(TRUE); }
void Oracle::draw()
{
	g_recorder.drawn.clear();
	impl_->decor->Build(RECT{ 0, 0, LXIMAGE, LYIMAGE }, POINT{ 320, 240 });
}
void Oracle::cheat(int number) { impl_->decor->CheatAction(number); }
bool Oracle::save_game() { return impl_->decor->CurrentWrite(1, 1); }
bool Oracle::load_game() { int mission; BOOL custom; return impl_->decor->CurrentRead(1, 1, &mission, &custom); }
bool Oracle::save_mission(int mission) { return impl_->decor->Write(1, mission, TRUE); }

void Oracle::point_at(int x, int y) { impl_->decor->SetCelHiliFromScreenPos({ x, y }); }
void Oracle::choose_tool(int menu, int index) { impl_->decor->SetIconLiftAndStuff(menu, index); }
void Oracle::click(int menu, int index, int x, int y, bool first, bool control)
{
	CDecor& d = *impl_->decor;
	const POINT cel = d.ScreenPosToCelPos({ x, y });
	const int keys = MK_LBUTTON | (control ? MK_CONTROL : 0);
	using Place = void (CDecor::*)(POINT, int, int, BOOL);
	static const Place kPlace[] = { &CDecor::PlaceDecor1, &CDecor::PlaceDecor2, &CDecor::PlaceDecor3, &CDecor::PlaceDecor4, &CDecor::PlaceDecor5,
		&CDecor::PlaceDecor6, &CDecor::PlaceDecor7, &CDecor::PlaceDecor8, &CDecor::PlaceDecor9, &CDecor::PlaceDecor10 };
	if (menu == 1) d.DeleteCel(cel);
	else (d.*kPlace[menu - 2])(cel, index, keys, first);
}
void Oracle::erase(int x, int y) { impl_->decor->DeleteCel(impl_->decor->ScreenPosToCelPos({ x, y })); }
#ifdef ORACLE_SB1
void Oracle::set_separate_starts(bool) {}
#else
void Oracle::set_separate_starts(bool on) { impl_->decor->SetBuildOfficialMissions(on); }
#endif

const std::vector<DrawCall>& Oracle::drawn() const { return g_recorder.drawn; }

extern "C" void blupi_srand(unsigned int seed);

void Oracle::leave()
{
	g_recorder.kept_seed = oracle_rand_state();
	impl_->kept = new Recorder(std::move(g_recorder));
	g_recorder = {};
}

void Oracle::enter()
{
	if (!impl_->kept) return;
	g_recorder = std::move(*impl_->kept);
	delete impl_->kept;
	impl_->kept = nullptr;
	blupi_srand(g_recorder.kept_seed);
}

void Oracle::set_player(int index, bool present, int team, const std::string& name)
{
	NetPlayer& p = impl_->network.m_players[index];
	p.bIsPresent = present;
	p.ready = TRUE;
	p.dpid = index + 1;
	p.team = team;
	snprintf(p.name, sizeof(p.name), "%s", name.c_str());
}

// As CEvent::NetStartPlay and ChangePhase(WM_PHASE_PLAY) do it.
bool Oracle::start_together(int mission, int team, bool host)
{
	CDecor& d = *impl_->decor;
	impl_->network.*Network::m_bHost = host;
	d.InitGamer();
	d.SetTeam(team);
	d.SetMulti(TRUE);
	if (!d.Read(1, mission, FALSE)) return false;
	d.AdaptDoors(FALSE, mission);
	d.PlayPrepare(TRUE);
	d.*Decor::m_blupiTransport = -1;
	d.ChangePhase(WM_PHASE_PLAY);
	d.KeyChange(0);
	InitRandom();
	d.SetTime(0);
	return true;
}

void Oracle::exchange() { impl_->decor->TreatNetData(); }

std::vector<Oracle::Packet> Oracle::take_sent()
{
	std::vector<Packet> out;
	for (Recorder::Packet& p : g_recorder.sent) out.push_back({ std::move(p.bytes), p.guaranteed });
	g_recorder.sent.clear();
	return out;
}

void Oracle::deliver(int from, const std::vector<std::uint8_t>& bytes) { g_recorder.inbox.push_back({ from, bytes, false }); }

std::vector<std::string> Oracle::notices() const
{
	std::vector<std::string> out;
	for (const auto& line : impl_->decor->*Decor::m_notifText)
		if (line[0] != 0) out.push_back(line);
	return out;
}

Snapshot Oracle::snapshot() const
{
	CDecor& d = *impl_->decor;
	Snapshot s;
	using enum Snapshot::Field;
#define GET(field, member) s[field] = d.*Decor::member
#define GET_POINT(fx, fy, member) s[fx] = (d.*Decor::member).x, s[fy] = (d.*Decor::member).y
	s[seed] = static_cast<int>(oracle_rand_state());
	GET(time, m_time); GET(phase, m_phase); GET(term, m_term); GET(music, m_music); GET(region, m_region); GET(paused, m_bPause);
	GET_POINT(camera_x, camera_y, m_posDecor); GET_POINT(size_x, size_y, m_dimDecor); GET(keys, m_keyPress); GET(last_keys, m_lastKeyPress);
	GET_POINT(x, y, m_blupiPos); GET_POINT(safe_x, safe_y, m_blupiValidPos); GET(action, m_blupiAction); GET(dir, m_blupiDir); GET(phase_of_action, m_blupiPhase);
	GET_POINT(speed_x, speed_y, m_blupiVitesse); GET(icon, m_blupiIcon); GET(channel, m_blupiChannel); GET_POINT(vector_x, vector_y, m_blupiVector); GET(lift, m_blupiTransport);
	GET(focus, m_blupiFocus); GET(air, m_blupiAir); GET(helico, m_blupiHelico); GET(jeep, m_blupiJeep); GET(tank, m_blupiTank); GET(skate, m_blupiSkate);
	GET(nage, m_blupiNage); GET(surf, m_blupiSurf); GET(vent, m_blupiVent); GET(suspend, m_blupiSuspend); GET(jump_aie, m_blupiJumpAie);
	GET(shield, m_blupiShield); GET(power, m_blupiPower); GET(cloud, m_blupiCloud); GET(hide, m_blupiHide);
	s[pos_helico_x] = (d.*Decor::m_blupiPosHelico).x;
	GET_POINT(pos_magic_x, pos_magic_y, m_blupiPosMagic); GET(restart, m_blupiRestart); GET(in_front, m_blupiFront);
	GET(bullet, m_blupiBullet); GET(perso, m_blupiPerso); GET(no_barre, m_blupiNoBarre);
	GET(time_shield, m_blupiTimeShield); GET(time_fire, m_blupiTimeFire); GET(time_mockery, m_blupiTimeMockery);
	GET(time_ouf, m_blupiTimeOuf); GET(action_ouf, m_blupiActionOuf); GET(fifo_count, m_blupiFifoNb); GET(level, m_blupiLevel);
#ifndef ORACLE_SB1
	GET(over, m_blupiOver); GET(invert, m_blupiInvert); GET(balloon, m_blupiBalloon); GET(ecrase, m_blupiEcrase);
	GET(cle, m_blupiCle); GET(dynamite, m_blupiDynamite); GET(time_no_asc, m_blupiTimeNoAsc);
#endif
	auto& j = d.*Decor::m_jauges;
	s[air_hidden] = j[0].GetHide(); s[air_type] = j[0].GetType(); s[air_level] = j[0].GetLevel();
	s[power_hidden] = j[1].GetHide(); s[power_type] = j[1].GetType(); s[power_level] = j[1].GetLevel();
	GET(helico_high, m_bHelicoMarch); GET(helico_low, m_bHelicoStop); GET(jeep_high, m_bJeepMarch); GET(jeep_low, m_bJeepStop);
	GET(found_key, m_bFoundCle); GET(custom, m_bPrivate); GET(mission, m_mission); GET(lives, m_nbVies); GET(treasures, m_nbTresor); GET(total_treasures, m_totalTresor);
	GET(goal_phase, m_goalPhase); GET_POINT(scroll_x, scroll_y, m_scrollPoint); GET_POINT(look_x, look_y, m_scrollAdd);
	GET(voyage_icon, m_voyageIcon);
	if (s[voyage_icon] != -1) {
		GET(voyage_channel, m_voyageChannel); GET(voyage_phase, m_voyagePhase); GET(voyage_total, m_voyageTotal);
		GET_POINT(voyage_x1, voyage_y1, m_voyageStart); GET_POINT(voyage_x2, voyage_y2, m_voyageEnd);
	}
	GET(shake, m_decorAction);
	if (s[shake] != 0) GET(shake_phase, m_decorPhase);
	GET(net_messages, m_netMessageIndex1);

	std::memcpy(s.front.data(), d.*Decor::m_decor, sizeof(s.front));
	std::memcpy(s.back.data(), d.*Decor::m_bigDecor, sizeof(s.back));
#ifndef ORACLE_SB1
	std::memcpy(s.ball_path.data(), d.*Decor::m_balleTraj, sizeof(s.ball_path));
	std::memcpy(s.travel_path.data(), d.*Decor::m_moveTraj, sizeof(s.travel_path));
#endif
	for (int i = 0; i < 200; ++i) {
		const MoveObject& m = (d.*Decor::m_moveObject)[i];
		s.entities[i] = { m.type, m.stepAdvance, m.stepRecede, m.timeStopStart, m.timeStopEnd, m.posStart.x, m.posStart.y, m.posEnd.x, m.posEnd.y,
			m.posCurrent.x, m.posCurrent.y, m.step, m.time, m.phase, m.channel, m.icon, m.unknown1, m.unknown2 };
#ifdef ORACLE_SB1
		if (i < 100) s.doors[i] = static_cast<std::uint8_t>((d.*Decor::m_doors)[i]);     // The first game has a hundred.
#else
		s.doors[i] = (d.*Decor::m_doors)[i];
#endif
	}
	s.crates.assign(d.*Decor::m_rankCaisse, d.*Decor::m_rankCaisse + d.*Decor::m_nbRankCaisse);
	s.crate_stack.assign(d.*Decor::m_linkCaisse, d.*Decor::m_linkCaisse + d.*Decor::m_nbLinkCaisse);
	for (int i = 0; i < s[fifo_count]; ++i) s.fifo.push_back({ (d.*Decor::m_blupiFifoPos)[i].x, (d.*Decor::m_blupiFifoPos)[i].y });
	for (int i = 0; i < 4; ++i) s.starts[i] = { (d.*Decor::m_blupiStartPos)[i].x, (d.*Decor::m_blupiStartPos)[i].y, (d.*Decor::m_blupiStartDir)[i] };
	for (std::size_t i = 0; i < s.others.size(); ++i) {
		if ((d.*Decor::m_netBlupiIcon)[i] == -1) continue;
		s.others[i] = { (d.*Decor::m_netBlupiPos)[i].x, (d.*Decor::m_netBlupiPos)[i].y, (d.*Decor::m_netBlupiIcon)[i], (d.*Decor::m_netBlupiSec)[i], (d.*Decor::m_netBlupiTransport)[i],
			(d.*Decor::m_netTransports)[i], (d.*Decor::m_netTimes)[i], (d.*Decor::m_netVitesses)[i].x, (d.*Decor::m_netVitesses)[i].y, (d.*Decor::m_netTimeSincePacket)[i] };
	}
	s.title = d.*Decor::m_missionTitle;
	s.sounds = std::move(g_recorder.sounds);
	g_recorder.sounds.clear();
	return s;
}
