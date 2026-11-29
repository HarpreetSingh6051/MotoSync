import React from "react";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { Colors } from "@/theme/tokens";

export const slides = [
  { scene: "route", title: "Ride together", body: "Choose a meetup and plan the route with your pack." },
  { scene: "radar", title: "See your pack live", body: "See who’s ahead and who’s catching up during a ride." },
  { scene: "split", title: "Split costs fairly", body: "Share fuel and food costs with the riders who joined." },
] as const;

export function RideIllustration({ scene }: { scene: typeof slides[number]["scene"] }) {
  return <Svg accessible={false} width="100%" height="100%" viewBox="0 0 320 230">
    <G fill="none" stroke={Colors.border} strokeWidth="1">
      {[40, 70, 100].map(r => <Circle key={r} cx="160" cy="115" r={r} />)}
      <Path d="M26 115h268 M160 10v210" strokeDasharray="3 7" />
    </G>
    {scene === "route" && <>
      <Path d="M40 174h48c45 0 5-66 52-66h39c45 0 12-55 53-55h47" fill="none" stroke={Colors.cardHover} strokeWidth="18" strokeLinecap="round" />
      <Path d="M40 174h48c45 0 5-66 52-66h39c45 0 12-55 53-55h47" fill="none" stroke={Colors.lime} strokeWidth="3" strokeDasharray="6 5" />
      <Circle cx="43" cy="174" r="8" fill={Colors.blue} />
      <Path d="M267 56V25l25 7-25 10" fill={Colors.lime} stroke={Colors.lime} strokeWidth="3" />
    </>}
    {scene === "radar" && <>
      <Path d="M160 115l54-83a100 100 0 0 1 45 69z" fill={Colors.blueSoft} />
      <Path d="M160 115l99-14" stroke={Colors.blue} strokeWidth="2" />
      {[[111,152],[158,110],[200,75]].map(([x,y],i) => <G key={x} transform={`translate(${x} ${y}) rotate(24)`}>
        <Circle r="20" fill={Colors.card} stroke={Colors.blueBorder} />
        <Path d="M0-13l10 23L0 5l-10 5z" fill={i === 1 ? Colors.lime : Colors.blue} />
      </G>)}
    </>}
    {scene === "split" && <>
      <Path d="M110 42h100v125l-10-6-10 6-10-6-10 6-10-6-10 6-10-6-10 6-10-6-10 6z" fill={Colors.card} stroke={Colors.blue} strokeWidth="2" />
      <Rect x="130" y="63" width="33" height="8" rx="4" fill={Colors.lime} />
      <Path d="M130 89h60m-60 15h45m-45 15h60" stroke={Colors.textMuted} strokeWidth="3" strokeLinecap="round"/>
      {[93,160,227].map(x => <G key={x}><Path d={`M160 143L${x} 190`} fill="none" stroke={Colors.blue} strokeDasharray="3 4"/><Circle cx={x} cy="191" r="13" fill={Colors.lime}/><Path d={`M${x-6} 191l4 4 8-9`} fill="none" stroke={Colors.background} strokeWidth="2"/></G>)}
    </>}
  </Svg>;
}
