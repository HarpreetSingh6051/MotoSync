import React from "react";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { Colors, TouchTargets } from "@/theme/tokens";

// The compass and two pack beacons from the MotoSync public-site mark.
export function MotoSyncMark() {
  return (
    <Svg
      accessible={false}
      width={TouchTargets.minTouch}
      height={TouchTargets.minTouch}
      viewBox="0 0 64 64"
    >
      <Rect width="64" height="64" rx="16" fill={Colors.surface} />
      <Circle
        cx="32"
        cy="32"
        r="25"
        fill="none"
        stroke={Colors.blueBorder}
        strokeDasharray="3 4"
      />
      <Path d="M32 11L48 45 32 37 16 45Z" fill={Colors.lime} />
      <Circle cx="32" cy="27" r="3" fill={Colors.violet} />
      <Circle cx="16" cy="22" r="3" fill={Colors.blue} />
      <Circle cx="48" cy="22" r="3" fill={Colors.lime} />
    </Svg>
  );
}
