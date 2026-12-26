// Compares what both games draw, as far as it can be seen.
#pragma once
#include "editor/editor.h"
#include "oracle/oracle.h"
#include "render/scene.h"

// Draws the frame of both games, lets the time pass in both, and returns the
// differences in words.
std::vector<std::string> draw_and_compare(Oracle& old, blupi::World& w, const blupi::SceneOptions& options = {});

// For pictures made elsewhere. `in_order` false: menus may draw in another order.
std::vector<std::string> compare_pictures(const blupi::GameData& data, const std::vector<DrawCall>& old, const blupi::DrawList& list, bool in_order = true);
