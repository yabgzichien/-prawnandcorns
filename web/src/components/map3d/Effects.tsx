"use client";

import { Bloom, EffectComposer, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import type { ModeLook } from "./atmosphere";

/**
 * Lightweight glow and tone mapping for sunset and night scenes.
 * Skipped in day mode and lite mode to keep GPU fill-rate fast on laptops and phones.
 */
export default function Effects({ look }: { look: ModeLook; tiltShift?: boolean }) {
  return (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur intensity={look.bloom[0]} luminanceThreshold={look.bloom[1]} luminanceSmoothing={0.2} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  );
}
