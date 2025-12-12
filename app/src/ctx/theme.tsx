import React, { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme } from 'react-native';

const KEY = '@theme_override';

type Theme = 'light' | 'dark';

interface ThemeContextType {
    theme: Theme;
    toggle: (t: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
    const colorScheme = useColorScheme() as Theme;
    const [theme, setTheme] = useState<Theme>(colorScheme);

    useEffect(() => {
        AsyncStorage.getItem(KEY).then(v => v && setTheme(v as Theme));
    }, []);

    const toggle = useCallback((t: Theme) => {
        setTheme(t);
        AsyncStorage.setItem(KEY, t);
    }, []);

    return (
        <ThemeContext.Provider value={{ theme, toggle }}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    const context = useContext(ThemeContext);
    if (context === undefined) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
}
