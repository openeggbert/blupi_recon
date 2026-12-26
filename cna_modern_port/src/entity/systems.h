// How the entities live: moving, animating, meeting each other.
#pragma once

#include "core/geometry.h"
#include "entity/entity.h"
#include "player/player.h"

namespace blupi {

struct World;

// One tick of everything that is not Blupi, in the order of the slots.
void step_entities(World& w);
// Shows the picture of the entity's present time and lets the time pass. Some
// kinds act at certain times of their animation, others end with it.
void animate(World& w, int slot);

// How far something flying from `p` gets. Glue balls mark their path as dangerous.
int free_flight(World& w, Point p, Point direction, EntityKind kind);
void splash_glue(World& w, Point p);

// One of the explosions of a stick of dynamite, off its place by (dx, dy).
void blast(World& w, int dynamite_slot, int dx, int dy);

// --- Meeting Blupi or each other
struct Touch {
	int slot = kNobody;
	bool near = false;          // Really touched, not only noticed (floor bombs).
};
Touch entity_touching_player(const World& w, Point p);
int charger_near(const World& w, Point p);
int player_bomb_touching(const World& w, Point p);
int target_of_ball(const World& w, Point p);
bool in_cloud_of_player(const World& w, Point p);
void wake_homing_bombs(World& w, Point p);
// Is something dangerous close enough for Blupi to mock it? The gesture, or None.
Action mockery(const World& w, Point p);

// --- Lifts
int lift_crossed(const World& w, const Rect& feet, Point from, Point to);
int lift_below(const World& w, Point p, int height);
bool is_sliding(const World& w, int slot);
struct Edges {
	bool left = false;          // Nothing under that foot.
	bool right = false;
	bool any() const { return left || right; }
};
Edges edges_on_lift(World& w, int slot);
void restart_lifts(World& w);

// --- Crates
void find_crates(World& w);
int crate_in_front(const World& w);
// Breaks a crate and the ones lying on it.
void break_crates(World& w, int slot);
// Moves a crate, and all that lie on it, to `to`.x. When pulling, only those
// right above it come along.
bool push_crate(World& w, int slot, Point to, bool pulling);
int crate_speed(const World& w, int fastest);

} // namespace blupi
