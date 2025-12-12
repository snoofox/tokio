import { useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme } from 'react-native';

const KEY = '@theme_override';

type Theme = 'light' | 'dark';

export function useTheme() {
    const colorScheme = useColorScheme() as Theme;
    const [theme, setTheme] = useState<Theme>(colorScheme);

    useEffect(() => {
        AsyncStorage.getItem(KEY).then(v => v && setTheme(v as Theme));
    }, []);

    const toggle = useCallback((t: Theme) => {
        setTheme(t);
        AsyncStorage.setItem(KEY, t);
    }, []);

    return [theme, toggle] as const;
}
