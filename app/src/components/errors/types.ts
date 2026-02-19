import { AxiosError } from "axios";

export interface ApiError {
  message: string;
  error?: string;
  errors?: Record<string, string>;
  status?: number;
}

export type ErrorType =
  | "network"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "rate_limit"
  | "server"
  | "validation"
  | "unknown";

export interface ParsedError {
  type: ErrorType;
  message: string;
  status?: number;
  details?: Record<string, string>;
  canRetry: boolean;
}

function extractStatusFromMessage(message: string): number | null {
  const match = message.match(/status code (\d+)/i);
  return match ? parseInt(match[1], 10) : null;
}

export function parseApiError(error: unknown): ParsedError {
  if (!error) {
    return {
      type: "unknown",
      message: "An unexpected error occurred",
      canRetry: false,
    };
  }

  const axiosError = error as AxiosError<ApiError>;
  let status = axiosError.response?.status;
  const responseData = axiosError.response?.data;

  if (!status && axiosError.message) {
    status = extractStatusFromMessage(axiosError.message) || undefined;
  }

  if (status) {
    const errorMessage = responseData?.error || responseData?.message || axiosError.message;

    switch (status) {
      case 400:
        return {
          type: "validation",
          message: errorMessage || "Invalid request. Please check your input.",
          status: 400,
          details: responseData?.errors,
          canRetry: false,
        };

      case 401:
        return {
          type: "unauthorized",
          message: "Your session has expired. Please log in again.",
          status: 401,
          canRetry: false,
        };

      case 403:
        return {
          type: "forbidden",
          message: "You don't have permission to access this resource.",
          status: 403,
          canRetry: false,
        };

      case 404:
        return {
          type: "not_found",
          message: errorMessage || "The requested resource was not found.",
          status: 404,
          canRetry: false,
        };

      case 409:
        return {
          type: "conflict",
          message: errorMessage || "This resource already exists.",
          status: 409,
          canRetry: false,
        };

      case 429:
        return {
          type: "rate_limit",
          message: "You're doing that too fast. Please wait a moment and try again.",
          status: 429,
          canRetry: true,
        };

      case 500:
      case 502:
      case 503:
      case 504:
        return {
          type: "server",
          message:
            status === 503
              ? "This feature is temporarily unavailable. Please try again later."
              : "Something went wrong on our end. Please try again.",
          status,
          canRetry: true,
        };

      default:
        return {
          type: "unknown",
          message: errorMessage || "An unexpected error occurred. Please try again.",
          status,
          canRetry: true,
        };
    }
  }

  if (axiosError.message === "Network Error" || axiosError.code === "ERR_NETWORK") {
    return {
      type: "network",
      message: "Unable to connect to the server. Please check your internet connection.",
      canRetry: true,
    };
  }
  return {
    type: "network",
    message: "Connection lost. Please try again.",
    canRetry: true,
  };
}

export function getErrorRetryDelay(error: unknown): number {
  const parsed = parseApiError(error);
  if (parsed.type === "rate_limit") {
    return 60000;
  }
  if (parsed.type === "server") {
    return 5000;
  }
  return 1000;
}
