import { memo, useMemo } from "react";
import { View } from "react-native";

type EyeType = "dot" | "squint" | "wide" | "closed" | "tired" | "happy" | "surprised";
type MouthType = "smile" | "flat" | "open" | "sad" | "smirk" | "tongue" | "beam";

type Preset = {
  name: string;
  bg: string;
  fg: string;
  eyes: EyeType;
  mouth: MouthType;
  blush?: boolean;
};

const PRESETS: Preset[] = [
  { name: "chill", bg: "#3d4f9f", fg: "#5865f2", eyes: "dot", mouth: "flat" },
  { name: "excited", bg: "#b71c1c", fg: "#ef5350", eyes: "wide", mouth: "smile" },
  { name: "cute", bg: "#6a1b9a", fg: "#ab47bc", eyes: "closed", mouth: "smile", blush: true },
  { name: "focused", bg: "#0277bd", fg: "#29b6f6", eyes: "wide", mouth: "flat" },
  { name: "smug", bg: "#1b5e20", fg: "#4caf50", eyes: "squint", mouth: "smirk" },
  { name: "joyful", bg: "#bf360c", fg: "#ff7043", eyes: "happy", mouth: "beam", blush: true },
  { name: "content", bg: "#880e4f", fg: "#f06292", eyes: "dot", mouth: "smile" },
  { name: "sleepy", bg: "#004d40", fg: "#26a69a", eyes: "tired", mouth: "flat" },
  { name: "surprised", bg: "#e65100", fg: "#ffa726", eyes: "surprised", mouth: "open" },
  { name: "skeptical", bg: "#1a237e", fg: "#5c6bc0", eyes: "squint", mouth: "flat" },
  { name: "sweet", bg: "#006064", fg: "#4dd0e1", eyes: "happy", mouth: "smile", blush: true },
  { name: "gloomy", bg: "#4e342e", fg: "#a1887f", eyes: "tired", mouth: "sad" },
  { name: "serene", bg: "#4a148c", fg: "#ce93d8", eyes: "closed", mouth: "smile", blush: true },
  { name: "giddy", bg: "#004d40", fg: "#69f0ae", eyes: "happy", mouth: "open", blush: true },
  { name: "aloof", bg: "#263238", fg: "#546e7a", eyes: "squint", mouth: "smirk" },
  { name: "playful", bg: "#880e3f", fg: "#ff4081", eyes: "closed", mouth: "tongue", blush: true },
];

const PRESET_MAP: Record<string, Preset> = {
  chill: PRESETS[0],
  excited: PRESETS[1],
  cute: PRESETS[2],
  focused: PRESETS[3],
  smug: PRESETS[4],
  joyful: PRESETS[5],
  content: PRESETS[6],
  sleepy: PRESETS[7],
  surprised: PRESETS[8],
  skeptical: PRESETS[9],
  sweet: PRESETS[10],
  gloomy: PRESETS[11],
  serene: PRESETS[12],
  giddy: PRESETS[13],
  aloof: PRESETS[14],
  playful: PRESETS[15],
  happy: PRESETS[10],
  thinking: PRESETS[9],
  explaining: PRESETS[6],
  roast: PRESETS[4],
  "side-eye": PRESETS[14],
};

function Eyes({
  type,
  size,
  eyeW,
  eyeR,
  gap,
}: {
  type: EyeType;
  size: number;
  eyeW: number;
  eyeR: number;
  gap: number;
}) {
  return (
    <View style={{ flexDirection: "row", gap, marginBottom: size * 0.12, alignItems: "center" }}>
      {[0, 1].map((i) => {
        if (type === "happy")
          return (
            <View key={i} style={{ width: eyeW * 1.4, height: eyeW * 0.75, overflow: "hidden" }}>
              <View
                style={{
                  width: eyeW * 1.4,
                  height: eyeW * 1.4,
                  borderRadius: eyeW * 0.7,
                  borderWidth: eyeW * 0.25,
                  borderColor: "white",
                  position: "absolute",
                  top: 0,
                }}
              />
            </View>
          );
        if (type === "surprised")
          return (
            <View
              key={i}
              style={{
                width: eyeW,
                height: eyeW * 1.5,
                borderRadius: eyeW * 0.5,
                backgroundColor: "white",
              }}
            />
          );
        if (type === "squint")
          return (
            <View
              key={i}
              style={{
                width: eyeW * 1.6,
                height: eyeW * 0.45,
                borderRadius: eyeW * 0.22,
                backgroundColor: "white",
              }}
            />
          );
        if (type === "wide")
          return (
            <View
              key={i}
              style={{
                width: eyeW * 1.25,
                height: eyeW * 1.25,
                borderRadius: eyeW * 0.625,
                backgroundColor: "white",
              }}
            />
          );
        if (type === "closed")
          return (
            <View
              key={i}
              style={{
                width: eyeW * 1.4,
                height: eyeW * 0.22,
                borderRadius: eyeW * 0.11,
                backgroundColor: "white",
              }}
            />
          );
        if (type === "tired")
          return (
            <View
              key={i}
              style={{
                width: eyeW * 1.2,
                height: eyeW * 0.55,
                borderRadius: eyeW * 0.27,
                backgroundColor: "white",
              }}
            />
          );
        // dot
        return (
          <View
            key={i}
            style={{ width: eyeW, height: eyeW, borderRadius: eyeR, backgroundColor: "white" }}
          />
        );
      })}
    </View>
  );
}

function Blush({ size }: { size: number }) {
  return (
    <View
      style={{
        width: size * 0.1,
        height: size * 0.05,
        borderRadius: size * 0.025,
        backgroundColor: "rgba(255,130,130,0.45)",
      }}
    />
  );
}

function Mouth({ type, size }: { type: MouthType; size: number }) {
  if (type === "beam")
    return (
      <View
        style={{
          width: size * 0.24,
          height: size * 0.12,
          borderBottomLeftRadius: size * 0.12,
          borderBottomRightRadius: size * 0.12,
          borderWidth: size * 0.03,
          borderColor: "white",
          borderTopWidth: 0,
        }}
      />
    );
  if (type === "smile")
    return (
      <View
        style={{
          width: size * 0.18,
          height: size * 0.09,
          borderBottomLeftRadius: size * 0.09,
          borderBottomRightRadius: size * 0.09,
          borderWidth: size * 0.03,
          borderColor: "white",
          borderTopWidth: 0,
        }}
      />
    );
  if (type === "sad")
    return (
      <View
        style={{
          width: size * 0.18,
          height: size * 0.09,
          borderTopLeftRadius: size * 0.09,
          borderTopRightRadius: size * 0.09,
          borderWidth: size * 0.03,
          borderColor: "white",
          borderBottomWidth: 0,
          marginTop: size * 0.02,
        }}
      />
    );
  if (type === "open")
    return (
      <View
        style={{
          width: size * 0.12,
          height: size * 0.09,
          borderRadius: size * 0.06,
          backgroundColor: "white",
        }}
      />
    );
  if (type === "smirk")
    return (
      <View
        style={{
          width: size * 0.14,
          height: size * 0.03,
          borderRadius: size * 0.015,
          backgroundColor: "white",
          marginLeft: size * 0.06,
        }}
      />
    );
  if (type === "tongue")
    return (
      <View
        style={{
          width: size * 0.14,
          height: size * 0.1,
          borderRadius: size * 0.06,
          backgroundColor: "white",
          overflow: "hidden",
          justifyContent: "flex-end",
          alignItems: "center",
        }}
      >
        <View
          style={{
            width: size * 0.08,
            height: size * 0.06,
            borderRadius: size * 0.03,
            backgroundColor: "#ffaaaa",
          }}
        />
      </View>
    );
  // flat
  return (
    <View
      style={{
        width: size * 0.18,
        height: size * 0.03,
        borderRadius: size * 0.015,
        backgroundColor: "white",
      }}
    />
  );
}

interface AvatarProps {
  name?: string;
  size: number;
  expression?: string;
  bg?: string;
  fg?: string;
}

export const Avatar = memo(({ name = "tokio", size, expression, bg, fg }: AvatarProps) => {
  const preset = useMemo(() => {
    const hash = name.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
    const hashPreset = PRESETS[hash % PRESETS.length];

    if (expression) {
      const exprPreset = PRESET_MAP[expression.toLowerCase().trim()];
      if (exprPreset) {
        return {
          ...exprPreset,
          bg: bg || (name ? hashPreset.bg : exprPreset.bg),
          fg: fg || (name ? hashPreset.fg : exprPreset.fg),
        };
      }
    }

    return {
      ...hashPreset,
      bg: bg || hashPreset.bg,
      fg: fg || hashPreset.fg,
    };
  }, [name, expression, bg, fg]);

  const faceSize = size * 0.88;
  const eyeW = size * 0.085;
  const gap = size * 0.18;

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: preset.bg,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: faceSize,
          height: faceSize,
          borderRadius: faceSize / 2,
          backgroundColor: preset.fg,
          position: "absolute",
          left: 0,
          bottom: 0,
          justifyContent: "center",
          alignItems: "center",
          paddingRight: size * 0.04,
          paddingBottom: size * 0.02,
        }}
      >
        <Eyes type={preset.eyes} size={size} eyeW={eyeW} eyeR={eyeW / 2} gap={gap} />

        {preset.blush && (
          <View
            style={{
              position: "absolute",
              flexDirection: "row",
              justifyContent: "space-between",
              width: size * 0.44,
              bottom: size * 0.3,
            }}
          >
            <Blush size={size} />
            <Blush size={size} />
          </View>
        )}

        <Mouth type={preset.mouth} size={size} />
      </View>
    </View>
  );
});
Avatar.displayName = "Avatar";
