import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { useWindowDimensions } from 'react-native';
import useSWRInfinite from 'swr/infinite';
import { router } from 'expo-router';
import Home from '../app/(app)/(tabs)/home';

jest.mock('swr/infinite');
jest.mock('react-native/Libraries/Utilities/useWindowDimensions');

const mockUseSWRInfinite = useSWRInfinite as jest.Mock;
const mockUseWindowDimensions = useWindowDimensions as jest.Mock;
const mockRouter = router as jest.Mocked<typeof router>;

const mockProducts = [
    { ID: 1, Title: 'P1', Price: '10', Category: 'C1' },
    { ID: 2, Title: 'P2', Price: '20', Category: 'C2' }
];

describe('Home Screen', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockUseWindowDimensions.mockReturnValue({ width: 375 });
    });

    it('renders skeleton on initial load', () => {
        mockUseSWRInfinite.mockReturnValue({
            data: undefined,
            isLoading: true,
            isValidating: false,
            size: 1,
            setSize: jest.fn(),
        });

        const { getByTestId } = render(<Home />);
        expect(getByTestId('home-skeleton')).toBeTruthy();
    });

    it('renders products and handles navigation', () => {
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: mockProducts, next: true, page: 1 }],
            isLoading: false,
            isValidating: false,
            size: 1,
            setSize: jest.fn(),
        });

        const { getByText } = render(<Home />);
        expect(getByText('P1')).toBeTruthy();
        
        fireEvent.press(getByText('P1'));
        expect(mockRouter.push).toHaveBeenCalledWith({
            pathname: '/product/[id]',
            params: { id: '1' }
        });
    });

    it('handles pagination (loadMore)', () => {
        const setSize = jest.fn();
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: mockProducts, next: true, page: 1 }],
            isLoading: false,
            isValidating: false,
            size: 1,
            setSize,
        });

        const { getByTestId } = render(<Home />);
        const flashList = getByTestId('flash-list');

        flashList.props.onEndReached();
        expect(setSize).toHaveBeenCalledWith(2);
    });

    it('prevents pagination when end is reached', () => {
        const setSize = jest.fn();
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: mockProducts, next: false, page: 1 }],
            isLoading: false,
            isValidating: false,
            size: 1,
            setSize,
        });

        const { getByTestId } = render(<Home />);
        getByTestId('flash-list').props.onEndReached();
        expect(setSize).not.toHaveBeenCalled();
    });

    it('prevents pagination while loading or validating', () => {
        const setSize = jest.fn();
        
        // While validating
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: mockProducts, next: true, page: 1 }],
            isLoading: false,
            isValidating: true,
            size: 1,
            setSize,
        });

        const { getByTestId, rerender } = render(<Home />);
        getByTestId('flash-list').props.onEndReached();
        expect(setSize).not.toHaveBeenCalled();

        // While loading
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: mockProducts, next: true, page: 1 }],
            isLoading: true,
            isValidating: false,
            size: 1,
            setSize,
        });
        rerender(<Home />);
        getByTestId('flash-list').props.onEndReached();
        expect(setSize).not.toHaveBeenCalled();
    });

    it('shows loading indicator in footer when validating more data', () => {
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: mockProducts, next: true, page: 1 }],
            isLoading: false,
            isValidating: true,
            size: 1,
            setSize: jest.fn(),
        });

        const { getByTestId } = render(<Home />);
        const flashList = getByTestId('flash-list');
        const Footer = () => flashList.props.ListFooterComponent();
        
        const { getByRole } = render(<Footer />);
        // ActivityIndicator is rendered as an ActivityIndicator (which is not a standard role easily queryable in all mocks, but let's check structure)
        // Actually we can just check if it returns null or not.
        expect(flashList.props.ListFooterComponent()).not.toBeNull();
    });

    it('hides loading indicator when list is empty or not validating', () => {
        // Empty list
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: [], next: true, page: 1 }],
            isLoading: false,
            isValidating: true,
            size: 1,
            setSize: jest.fn(),
        });
        let { getByTestId } = render(<Home />);
        expect(getByTestId('flash-list').props.ListFooterComponent()).toBeNull();

        // Not validating
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: mockProducts, next: true, page: 1 }],
            isLoading: false,
            isValidating: false,
            size: 1,
            setSize: jest.fn(),
        });
        const result = render(<Home />);
        expect(result.getByTestId('flash-list').props.ListFooterComponent()).toBeNull();
    });

    it('adapts column count to screen width', () => {
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: mockProducts, next: true, page: 1 }],
            isLoading: false,
            isValidating: false,
            size: 1,
            setSize: jest.fn(),
        });

        const testWidths = [
            { width: 1600, expected: 6 },
            { width: 1280, expected: 5 },
            { width: 1024, expected: 4 },
            { width: 768, expected: 3 },
            { width: 375, expected: 2 },
        ];

        testWidths.forEach(({ width, expected }) => {
            mockUseWindowDimensions.mockReturnValue({ width });
            const { getByTestId, unmount } = render(<Home />);
            expect(getByTestId('flash-list').props.numColumns).toBe(expected);
            unmount();
        });
    });
});