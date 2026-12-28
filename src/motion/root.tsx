import React from "react";
import { Composition, registerRoot } from "remotion";
import { StudioMovie } from "./StudioMovie";
import { dimensions, frames, fps } from "../lib/timeline";
import type { Edit } from "../types/studio";
const edit: Edit = { durationSec: 15, tracks: [], aspectRatio: "9:16", resolution: "1080p" };
registerRoot(() => (
  <Composition
    id="Studio"
    component={StudioMovie}
    fps={fps}
    defaultProps={{ edit }}
    durationInFrames={frames(edit.durationSec)}
    {...dimensions(edit)}
    calculateMetadata={({ props }) => ({
      ...dimensions(props.edit),
      durationInFrames: frames(props.edit.durationSec),
    })}
  />
));
