import React from "react";
import { View, ViewProps } from "react-native";

const SvgMock = React.forwardRef<View, ViewProps & Record<string, unknown>>((props, ref) => (
  <View ref={ref} {...props} testID="svg-mock" />
));
SvgMock.displayName = "SvgMock";
export const ReactComponent = SvgMock;
export default SvgMock;
