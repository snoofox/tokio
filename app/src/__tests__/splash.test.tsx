import React from 'react';
import { render } from '@testing-library/react-native';
import { SplashScreen } from 'expo-router';
import SplashScreenController from '../app/splash';
import { useAuth } from '../ctx/auth';

jest.mock('../ctx/auth');

const mockUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;
const mockSplashScreen = SplashScreen as jest.Mocked<typeof SplashScreen>;

const mockUser = {

    ID: 1,

    Name: 'Test User',

    Email: 'test@test.com',

    Pics: 'avatar.jpg',

    Age: 25,

    Gender: 'male',

    Pref: {}

};



describe('SplashScreenController Edge Cases', () => {

    beforeEach(() => {

        jest.clearAllMocks();

    });



    it('should not hide splash when user is undefined (auth loading)', () => {

        mockUseAuth.mockReturnValue({

            user: undefined,

            accessToken: null,

            login: jest.fn(),

            register: jest.fn(),

            handleLogout: jest.fn(),

            refreshUser: jest.fn(),

        });



        render(<SplashScreenController fontsLoaded={true} />);



        expect(mockSplashScreen.hideAsync).not.toHaveBeenCalled();

    });



    it('should not hide splash when fonts are not loaded', () => {

        mockUseAuth.mockReturnValue({

            user: mockUser as any,

            accessToken: 'token',

            login: jest.fn(),

            register: jest.fn(),

            handleLogout: jest.fn(),

            refreshUser: jest.fn(),

        });



        render(<SplashScreenController fontsLoaded={false} />);



        expect(mockSplashScreen.hideAsync).not.toHaveBeenCalled();

    });



    it('should not hide splash when both conditions fail', () => {

        mockUseAuth.mockReturnValue({

            user: undefined,

            accessToken: null,

            login: jest.fn(),

            register: jest.fn(),

            handleLogout: jest.fn(),

            refreshUser: jest.fn(),

        });



        render(<SplashScreenController fontsLoaded={false} />);



        expect(mockSplashScreen.hideAsync).not.toHaveBeenCalled();

    });



    it('should hide splash when user is null (logged out) and fonts loaded', () => {

        mockUseAuth.mockReturnValue({

            user: null,

            accessToken: null,

            login: jest.fn(),

            register: jest.fn(),

            handleLogout: jest.fn(),

            refreshUser: jest.fn(),

        });



        render(<SplashScreenController fontsLoaded={true} />);



        expect(mockSplashScreen.hideAsync).toHaveBeenCalledTimes(1);

    });



    it('should hide splash when user is authenticated and fonts loaded', () => {

        mockUseAuth.mockReturnValue({

            user: mockUser as any,

            accessToken: 'token',

            login: jest.fn(),

            register: jest.fn(),

            handleLogout: jest.fn(),

            refreshUser: jest.fn(),

        });



        render(<SplashScreenController fontsLoaded={true} />);



        expect(mockSplashScreen.hideAsync).toHaveBeenCalledTimes(1);

    });



    it('should render null component', () => {

        mockUseAuth.mockReturnValue({

            user: mockUser as any,

            accessToken: 'token',

            login: jest.fn(),

            register: jest.fn(),

            handleLogout: jest.fn(),

            refreshUser: jest.fn(),

        });



        const result = render(<SplashScreenController fontsLoaded={true} />);



        expect(result.toJSON()).toBeNull();

    });

});
