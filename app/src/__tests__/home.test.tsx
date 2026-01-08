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
    {
        ID: 1,
        Title: 'Product 1',
        Price: '$10',
        Category: 'Category 1',
        Image: 'image1.jpg'
    },
    {
        ID: 2,
        Title: 'Product 2',
        Price: '$20',
        Category: 'Category 2',
        Image: 'image2.jpg'
    }
];

describe('Home Screen', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockUseWindowDimensions.mockReturnValue({ width: 375 });
    });

    it('renders skeleton when loading and no data', () => {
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

    it('renders products when data is available', () => {
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: mockProducts, next: true, page: 1 }],
            isLoading: false,
            isValidating: false,
            size: 1,
            setSize: jest.fn(),
        });

        const { getByText } = render(<Home />);
        expect(getByText('Product 1')).toBeTruthy();
        expect(getByText('Product 2')).toBeTruthy();
        expect(getByText('Discover')).toBeTruthy();
    });

    it('renders empty state correctly', () => {
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: [], next: false, page: 1 }],
            isLoading: false,
            isValidating: false,
            size: 1,
            setSize: jest.fn(),
        });

        const { getByText, queryByText } = render(<Home />);
        expect(getByText('Discover')).toBeTruthy();
        expect(queryByText('Product 1')).toBeNull();
    });

    it('navigates to product details when a product is pressed', () => {
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: mockProducts, next: true, page: 1 }],
            isLoading: false,
            isValidating: false,
            size: 1,
            setSize: jest.fn(),
        });

        const { getByText } = render(<Home />);
        fireEvent.press(getByText('Product 1'));

        expect(mockRouter.push).toHaveBeenCalledWith({
            pathname: '/product/[id]',
            params: { id: '1' }
        });
    });

    it('loads more products when end is reached', () => {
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

    it('does not load more if already loading or validating', () => {
        const setSize = jest.fn();
        
        // Mock loading state
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: mockProducts, next: true, page: 1 }],
            isLoading: true,
            isValidating: false,
            size: 1,
            setSize,
        });

        const { getByTestId, rerender } = render(<Home />);
        getByTestId('flash-list').props.onEndReached();
        expect(setSize).not.toHaveBeenCalled();

        // Mock validating state
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: mockProducts, next: true, page: 1 }],
            isLoading: false,
            isValidating: true,
            size: 1,
            setSize,
        });

        rerender(<Home />);
        getByTestId('flash-list').props.onEndReached();
        expect(setSize).not.toHaveBeenCalled();
    });

    it('handles different column counts based on width', () => {
        mockUseSWRInfinite.mockReturnValue({
            data: [{ products: mockProducts, next: true, page: 1 }],
            isLoading: false,
            isValidating: false,
            size: 1,
            setSize: jest.fn(),
        });

        // Desktop width
        mockUseWindowDimensions.mockReturnValue({ width: 1600 });
        const { getByTestId, rerender } = render(<Home />);
        let flashList = getByTestId('flash-list');
        expect(flashList.props.numColumns).toBe(6);

        // Tablet width
        mockUseWindowDimensions.mockReturnValue({ width: 1024 });
        rerender(<Home />);
        flashList = getByTestId('flash-list');
        expect(flashList.props.numColumns).toBe(4);

        // Mobile width
        mockUseWindowDimensions.mockReturnValue({ width: 375 });
        rerender(<Home />);
        flashList = getByTestId('flash-list');
        expect(flashList.props.numColumns).toBe(2);
    });
});
