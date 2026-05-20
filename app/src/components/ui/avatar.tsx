import { memo, useMemo } from "react";
import { View } from "react-native";

type EyeType = "dot" | "squint" | "wide" | "closed" | "tired" | "happy" | "surprised";
type MouthType = "smile" | "flat" | "open" | "sad" | "smirk" | "tongue" | "beam";

type Preset = {
  bg: string;
  fg: string;
  eyes: EyeType;
  mouth: MouthType;
  blush?: boolean;
};

const PRESETS: Preset[] = [
  { bg: "#3d4f9f", fg: "#5865f2", eyes: "dot", mouth: "flat" }, // chill
  { bg: "#b71c1c", fg: "#ef5350", eyes: "wide", mouth: "smile" }, // excited
  { bg: "#6a1b9a", fg: "#ab47bc", eyes: "closed", mouth: "smile", blush: true }, // cute
  { bg: "#0277bd", fg: "#29b6f6", eyes: "wide", mouth: "flat" }, // focused
  { bg: "#1b5e20", fg: "#4caf50", eyes: "squint", mouth: "smirk" }, // smug
  { bg: "#bf360c", fg: "#ff7043", eyes: "happy", mouth: "beam", blush: true }, // joyful
  { bg: "#880e4f", fg: "#f06292", eyes: "dot", mouth: "smile" }, // content
  { bg: "#004d40", fg: "#26a69a", eyes: "tired", mouth: "flat" }, // sleepy
  { bg: "#e65100", fg: "#ffa726", eyes: "surprised", mouth: "open" }, // surprised
  { bg: "#1a237e", fg: "#5c6bc0", eyes: "squint", mouth: "flat" }, // skeptical
  { bg: "#006064", fg: "#4dd0e1", eyes: "happy", mouth: "smile", blush: true }, // sweet
  { bg: "#4e342e", fg: "#a1887f", eyes: "tired", mouth: "sad" }, // gloomy
  { bg: "#4a148c", fg: "#ce93d8", eyes: "closed", mouth: "smile", blush: true }, // serene
  { bg: "#004d40", fg: "#69f0ae", eyes: "happy", mouth: "open", blush: true }, // giddy
  { bg: "#263238", fg: "#546e7a", eyes: "squint", mouth: "smirk" }, // aloof
  { bg: "#880e3f", fg: "#ff4081", eyes: "closed", mouth: "tongue", blush: true }, // playful
];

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
    <View style={{ flexDirection: "row", gap, marginBottom: size * 0.16, alignItems: "center" }}>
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
                borderRadius: eyeW * 0.3,
                backgroundColor: "white",
              }}
            />
          );
        if (type === "wide")
          return (
            <View
              key={i}
              style={{
                width: eyeW * 1.2,
                height: eyeW * 1.2,
                borderRadius: eyeW * 0.6,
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
                borderRadius: eyeW * 0.15,
                backgroundColor: "white",
              }}
            />
          );
        if (type === "tired")
          return (
            <View
              key={i}
              style={{
                width: eyeW * 1.1,
                height: eyeW * 0.55,
                borderRadius: eyeW * 0.3,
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
        width: size * 0.09,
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
          width: size * 0.26,
          height: size * 0.13,
          borderBottomLeftRadius: size * 0.13,
          borderBottomRightRadius: size * 0.13,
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
          marginTop: size * 0.04,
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
          width: size * 0.12,
          height: size * 0.03,
          borderRadius: size * 0.015,
          backgroundColor: "white",
          marginLeft: size * 0.08,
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
        width: size * 0.2,
        height: size * 0.03,
        borderRadius: size * 0.015,
        backgroundColor: "white",
      }}
    />
  );
}

export const Avatar = memo(({ name, size }: { name: string; size: number }) => {
  const preset = useMemo(() => {
    const hash = name.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
    return PRESETS[hash % PRESETS.length];
  }, [name]);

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
        {preset.blush ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: size * 0.05 }}>
            <Blush size={size} />
            <Mouth type={preset.mouth} size={size} />
            <Blush size={size} />
          </View>
        ) : (
          <Mouth type={preset.mouth} size={size} />
        )}
      </View>
    </View>
  );
});
Avatar.displayName = "Avatar";
