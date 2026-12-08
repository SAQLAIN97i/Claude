import React from "react";
import { Composition, registerRoot } from "remotion";
import { KingShort, KING_FRAMES } from "./videos/king/King";

// Native 1440x2560 (2K vertical). The film scales every pixel-sized parameter by
// outputHeight/1920, so this is the same image as a 1.3333 upscale of the 1080x1920 composition.
const Root = () => (
  <Composition id="KingShort" component={KingShort as React.FC} durationInFrames={KING_FRAMES} fps={30} width={1440} height={2560} />
);

registerRoot(Root);
