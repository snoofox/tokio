import React from 'react';
import { View } from 'react-native';

const SvgMock = React.forwardRef((props: any, ref: any) => <View ref={ref} {...props} testID="svg-mock" />);

export const ReactComponent = SvgMock;
export default SvgMock;
