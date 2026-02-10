const { render } = require("@testing-library/react-native");
const { SplashScreen } = require("expo-router");
const SplashScreenController = require("../app/splash").default;
const { useAuth } = require("../ctx/auth");

jest.mock("../ctx/auth");

const mockUseAuth = useAuth;
const mockSplashScreen = SplashScreen;

const mockUser = {
  ID: 1,

  Name: "Test User",

  Email: "test@test.com",

  Pics: "avatar.jpg",

  Age: 25,

  Gender: "male",
  Pref: [],
};

describe("SplashScreenController Edge Cases", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should not hide splash when user is undefined (auth loading)", () => {
    mockUseAuth.mockReturnValue({
      user: undefined,

      accessToken: null,

      login: jest.fn(),

      register: jest.fn(),

      handleLogout: jest.fn(),

      refreshUser: jest.fn(),

      updateProfile: jest.fn(),
    });

    render(<SplashScreenController fontsLoaded={true} />);

    expect(mockSplashScreen.hideAsync).not.toHaveBeenCalled();
  });

  it("should not hide splash when fonts are not loaded", () => {
    mockUseAuth.mockReturnValue({
      user: mockUser,

      accessToken: "token",

      login: jest.fn(),

      register: jest.fn(),

      handleLogout: jest.fn(),

      refreshUser: jest.fn(),

      updateProfile: jest.fn(),
    });

    render(<SplashScreenController fontsLoaded={false} />);

    expect(mockSplashScreen.hideAsync).not.toHaveBeenCalled();
  });

  it("should not hide splash when both conditions fail", () => {
    mockUseAuth.mockReturnValue({
      user: undefined,

      accessToken: null,

      login: jest.fn(),

      register: jest.fn(),

      handleLogout: jest.fn(),

      refreshUser: jest.fn(),

      updateProfile: jest.fn(),
    });

    render(<SplashScreenController fontsLoaded={false} />);

    expect(mockSplashScreen.hideAsync).not.toHaveBeenCalled();
  });

  it("should hide splash when user is null (logged out) and fonts loaded", () => {
    mockUseAuth.mockReturnValue({
      user: null,

      accessToken: null,

      login: jest.fn(),

      register: jest.fn(),

      handleLogout: jest.fn(),

      refreshUser: jest.fn(),

      updateProfile: jest.fn(),
    });

    render(<SplashScreenController fontsLoaded={true} />);

    expect(mockSplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  });

  it("should hide splash when user is authenticated and fonts loaded", () => {
    mockUseAuth.mockReturnValue({
      user: mockUser,

      accessToken: "token",

      login: jest.fn(),

      register: jest.fn(),

      handleLogout: jest.fn(),

      refreshUser: jest.fn(),

      updateProfile: jest.fn(),
    });

    render(<SplashScreenController fontsLoaded={true} />);

    expect(mockSplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  });

  it("should render null component", () => {
    mockUseAuth.mockReturnValue({
      user: mockUser,

      accessToken: "token",

      login: jest.fn(),

      register: jest.fn(),

      handleLogout: jest.fn(),

      refreshUser: jest.fn(),

      updateProfile: jest.fn(),
    });

    const result = render(<SplashScreenController fontsLoaded={true} />);

    expect(result.toJSON()).toBeNull();
  });
});
