import React from "react";
import { Composition } from "remotion";
import { Film, FILM_ID, FILM_FRAMES } from "./film";

// 1080x1920 at 30 fps here; the 2K vertical master is produced with --scale 1.3333 (1440x2560).
export const Root: React.FC = () => (
  <Composition
    id={FILM_ID}
    component={Film as React.ComponentType}
    durationInFrames={FILM_FRAMES}
    fps={30}
    width={1080}
    height={1920}
  />
);
