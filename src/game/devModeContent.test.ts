import assert from "node:assert/strict";
import test from "node:test";
import { devModeOverzicht } from "./devModeContent";
import { GOING_WEST_STREEK_AANTAL } from "./worldGoingWest";
import { TUTORIAL_STREEK_AANTAL } from "./world";

test("devModeOverzicht: beide campagnes met alle streken en 9 vakjes per streek", () => {
  const [tutorial, goingWest] = devModeOverzicht();
  assert.equal(tutorial.streken.length, TUTORIAL_STREEK_AANTAL);
  assert.equal(goingWest.streken.length, GOING_WEST_STREEK_AANTAL);
  for (const s of [...tutorial.streken, ...goingWest.streken]) {
    assert.equal(s.terrein.length, 9);
    assert.ok(s.naam.length > 0);
  }
});

test("devModeOverzicht: Going West-rivier en Wampanoag-streek staan erin", () => {
  const gw = devModeOverzicht()[1];
  assert.ok(gw.streken[11].gebeurtenissen.some((g) => g.includes("Ohio")));
  assert.ok(gw.streken[5].gebeurtenissen.some((g) => g.includes("Wampanoag")));
});
