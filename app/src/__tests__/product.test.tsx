import React from 'react';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';
import { useWindowDimensions, Share } from 'react-native';
import useSWR from 'swr';
import useSWRInfinite from 'swr/infinite';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import ProductDetails from '../app/(app)/(tabs)/product/[id]';
import http from '../utils/http';

jest.mock('swr');
jest.mock('swr/infinite');
jest.mock('react-native/Libraries/Utilities/useWindowDimensions');
jest.mock('../utils/http', () => ({
    post: jest.fn(),
    get: jest.fn(),
}));

const mockUseSWR = useSWR as jest.Mock;
const mockUseSWRInfinite = useSWRInfinite as jest.Mock;
const mockUseWindowDimensions = useWindowDimensions as jest.Mock;
const mockRouter = router as jest.Mocked<typeof router>;
const mockSearchParams = useLocalSearchParams as jest.Mock;
const mockHttp = http as jest.Mocked<typeof http>;

const mockProduct = {
    ID: 1,
    Title: 'Test Product',
    Brand: 'Test Brand',
    Price: 100,
    Currency: '$',
    Category: 'Test Category',
    Fabric: 'Cotton',
    Fit: 'Regular',
    Gender: 'Unisex',
    Color: 'Black',
    Desc: '<p>Test Description</p>',
    Images: ['image1.jpg', 'image2.jpg'],
};

const mockProductResponse = {
    product: mockProduct,
    user_action: 'like',
    is_bookmarked: false,
};

const mockComments = [
    {
        ID: 1,
        Text: 'Great product!',
        CreatedAt: '2023-01-01',
        User: { ID: 1, Name: 'User 1' },
    },
    {
        ID: 2,
        Text: 'Nice fit',
        CreatedAt: '2023-01-02',
        User: { ID: 2, Name: 'User 2' },
    }
];

describe('Product Details Screen', () => {
    const mutateProduct = jest.fn();
    const mutateComments = jest.fn();
    const setSize = jest.fn();

    beforeEach(() => {
        jest.clearAllMocks();
        mockUseWindowDimensions.mockReturnValue({ width: 375 });
        mockSearchParams.mockReturnValue({ id: '1' });
        mockUseSWR.mockReturnValue({
            data: mockProductResponse,
            mutate: mutateProduct,
        });
        mockUseSWRInfinite.mockReturnValue({
            data: [{ comments: mockComments, next: true, page: 1, total: 2 }],
            mutate: mutateComments,
            size: 1,
            setSize,
            isValidating: false,
        });
    });

    it('renders skeleton when loading', () => {
        mockUseSWR.mockReturnValue({ data: undefined });

        const { getByTestId } = render(<ProductDetails />);
        expect(getByTestId('product-skeleton')).toBeTruthy();
    });

    it('renders product details correctly', () => {
        const { getByText } = render(<ProductDetails />);
        
        expect(getByText('Test Product')).toBeTruthy();
        expect(getByText('$ 100')).toBeTruthy();
        expect(getByText('Test Brand')).toBeTruthy();
        expect(getByText('Cotton')).toBeTruthy();
        expect(getByText('Comments (2)')).toBeTruthy();
    });

    it('renders comments list', () => {
        const { getByText } = render(<ProductDetails />);
        expect(getByText('Great product!')).toBeTruthy();
        expect(getByText('Nice fit')).toBeTruthy();
    });

    it('loads more comments on scroll end', () => {
        const { getByTestId } = render(<ProductDetails />);
        const list = getByTestId('flash-list');
        
        list.props.onEndReached();
        expect(setSize).toHaveBeenCalledWith(2);
    });

    it('toggles like action', async () => {
        mockHttp.post.mockResolvedValue({});
        const { getByText } = render(<ProductDetails />);
        
        // Initial state is 'liked' (favorite icon)
        const likeBtn = getByText('favorite');
        fireEvent.press(likeBtn);

        await waitFor(() => {
            expect(mockHttp.post).toHaveBeenCalledWith('/event', {
                product_id: 1,
                action: 'like'
            });
            expect(mutateProduct).toHaveBeenCalled();
        });
    });

    it('toggles save action', async () => {
        mockHttp.post.mockResolvedValue({});
        const { getByText } = render(<ProductDetails />);
        
        // Initial state is not saved (bookmark-border icon)
        const saveBtn = getByText('bookmark-border');
        fireEvent.press(saveBtn);

        await waitFor(() => {
            expect(mockHttp.post).toHaveBeenCalledWith('/bookmark', {
                product_id: 1
            });
            expect(mutateProduct).toHaveBeenCalled();
        });
    });

    it('handles AI chat', () => {
        const { getByText } = render(<ProductDetails />);
        const aiBtn = getByText('Ask AI about this product');
        
        fireEvent.press(aiBtn);
        
        expect(Haptics.impactAsync).toHaveBeenCalled();
        expect(mockRouter.push).toHaveBeenCalledWith(expect.objectContaining({
            pathname: '/spotlight',
            params: expect.objectContaining({
                sharedProduct: expect.stringContaining('Test Product')
            })
        }));
    });

    it('handles sharing', async () => {
        const { getByText } = render(<ProductDetails />);
        const shareBtn = getByText('share');
        
        fireEvent.press(shareBtn);
        
        expect(Haptics.impactAsync).toHaveBeenCalled();
        await waitFor(() => {
            expect(Share.share).toHaveBeenCalled();
        });
    });

    it('shows error when product not found or API fails', () => {
        mockUseSWR.mockReturnValue({
            data: undefined,
            error: new Error('Failed to fetch'),
        });

        const { getByText } = render(<ProductDetails />);
        expect(getByText('Product Not Found')).toBeTruthy();
    });

    it('rolls back like action on API failure', async () => {
        mockHttp.post.mockRejectedValue(new Error('API Error'));
        const { getByText } = render(<ProductDetails />);
        
        // Initial: liked (favorite)
        const likeBtn = getByText('favorite');
        fireEvent.press(likeBtn);

        // Optimistically updates to not liked (favorite-border)
        // We can't easily check the intermediate state without a complex setup or assume it happens fast.
        // But we wait for the rejection.
        
        await waitFor(() => {
            expect(mockHttp.post).toHaveBeenCalled();
        });

        // Should be rolled back to 'favorite'
        expect(getByText('favorite')).toBeTruthy();
    });

    it('renders comment with missing user name', () => {
        const malformedComment = {
            ID: 3,
            Text: 'No name comment',
            CreatedAt: '2023-01-03',
            User: { ID: 3, Name: '' },
        };
        mockUseSWRInfinite.mockReturnValue({
            data: [{ comments: [malformedComment], next: false, page: 1, total: 1 }],
            mutate: jest.fn(),
            size: 1,
            setSize,
            isValidating: false,
        });

        const { getByText } = render(<ProductDetails />);
        expect(getByText('U')).toBeTruthy(); // Fallback for empty name
        expect(getByText('No name comment')).toBeTruthy();
    });

    it('submits a new comment', async () => {
        mockHttp.post.mockResolvedValue({});
        const { getByPlaceholderText, getByText } = render(<ProductDetails />);
        
        const input = getByPlaceholderText('Add a comment...');
        fireEvent.changeText(input, 'New Comment');
        
        const sendBtn = getByText('arrow-upward');
        fireEvent.press(sendBtn);

        await waitFor(() => {
            expect(mockHttp.post).toHaveBeenCalledWith('/comment', {
                product_id: 1,
                text: 'New Comment',
                parent_id: null
            });
            expect(mutateComments).toHaveBeenCalled();
        });
    });

    it('handles rapid like toggling (debounce/race condition)', async () => {
        mockHttp.post.mockResolvedValue({});
        const { getByText } = render(<ProductDetails />);
        
        const likeBtn = getByText('favorite');
        
        // Rapidly press 3 times
        fireEvent.press(likeBtn);
        fireEvent.press(likeBtn);
        fireEvent.press(likeBtn);

        // Should result in 3 API calls (or debounced, depending on implementation)
        // Current implementation does NOT debounce, so 3 calls expected.
        // Final state should toggle 3 times: like -> dislike -> like -> dislike
        // Wait, initial is 'liked'.
        // 1. Press -> disliked
        // 2. Press -> liked
        // 3. Press -> disliked
        
        await waitFor(() => {
            expect(mockHttp.post).toHaveBeenCalledTimes(3);
        });
    });

    it('handles network timeout on comment submission', async () => {
        mockHttp.post.mockRejectedValue(new Error('Network Error'));
        const { getByPlaceholderText, getByText } = render(<ProductDetails />);
        
        const input = getByPlaceholderText('Add a comment...');
        fireEvent.changeText(input, 'Timeout Comment');
        
        const sendBtn = getByText('arrow-upward');
        fireEvent.press(sendBtn);

        await waitFor(() => {
            expect(mockHttp.post).toHaveBeenCalled();
        });
    });

    it('renders malformed HTML description safely', () => {
        const malformedProduct = { ...mockProductResponse, product: { ...mockProduct, Desc: '<p>Unclosed tag' } };
        mockUseSWR.mockReturnValue({ data: malformedProduct });
        
        const { getByText } = render(<ProductDetails />);
        expect(getByText('Description')).toBeTruthy();
    });

    it('handles concurrent identical action calls', async () => {
        mockHttp.post.mockResolvedValue({});
        const { getByText } = render(<ProductDetails />);
        const likeBtn = getByText('favorite');
        
        await act(async () => {
            fireEvent.press(likeBtn);
            fireEvent.press(likeBtn);
        });

        expect(mockHttp.post).toHaveBeenCalledTimes(2);
    });

    it('handles empty images array safely', () => {
        const noImagesProduct = { ...mockProductResponse, product: { ...mockProduct, Images: [] } };
        mockUseSWR.mockReturnValue({ data: noImagesProduct });
        
        const { queryByRole } = render(<ProductDetails />);
        // ProductCarousel returns null if no images
    });

    it('handles empty comments page correctly', () => {
        mockUseSWRInfinite.mockReturnValue({
            data: [{ comments: [], next: false, page: 1, total: 0 }],
            size: 1,
            setSize,
            isValidating: false,
        });

        const { getByText } = render(<ProductDetails />);
        expect(getByText('Comments (0)')).toBeTruthy();
    });

    it('handles undefined comment pages or missing comments property safely', () => {
        mockUseSWRInfinite.mockReturnValue({
            data: [undefined, { comments: undefined }],
            size: 1,
            setSize,
            isValidating: false,
        });

        const { getByText } = render(<ProductDetails />);
        // Should default to 0 count and empty list, not crash
        expect(getByText('Comments (0)')).toBeTruthy();
    });

    it('hides Color if value is default (case-insensitive) and Gender if value is unisex', () => {
        const customProduct = {
            ...mockProductResponse,
            product: {
                ...mockProduct,
                Color: 'default',
                Gender: 'UNISEX',
            }
        };
        mockUseSWR.mockReturnValue({ data: customProduct });

        const { queryByText } = render(<ProductDetails />);
        
        // Should not find these labels since their values trigger exclusion
        expect(queryByText('Color')).toBeNull();
        expect(queryByText('Gender')).toBeNull();
        
        // Fabric should still be there
        expect(queryByText('Fabric')).toBeTruthy();
    });
});