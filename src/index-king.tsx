import React from "react";
import { Composition, registerRoot } from "remotion";
import { KingShort, KING_FRAMES } from "./videos/king/King";

const Root = () => (
  <Composition id="KingShort" component={KingShort as React.FC} durationInFrames={KING_FRAMES} fps={30} width={1080} height={1920} />
);

registerRoot(Root);
