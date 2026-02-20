import axios from "axios";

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

export function parseApiError(error: unknown): ParsedError {
  if (!error) {
    return {
      type: "unknown",
      message: "An unexpected error occurred",
      canRetry: false,
    };
  }

  let status: number | undefined;
  let errorMessage: string | undefined;
  let details: Record<string, string> | undefined;

  // Attempt to parse Axios specific error structure
  if (axios.isAxiosError(error)) {
    status = error.response?.status || error.status;
    const data = error.response?.data as ApiError | undefined;

    errorMessage = data?.error || data?.message || error.message;
    details = data?.errors;

    // Explicit network drop check in Axios
    if (error.code === "ERR_NETWORK" || error.message === "Network Error") {
      return {
        type: "network",
        message: "Unable to connect to the server. Please check your internet connection.",
        canRetry: true,
      };
    }
  } else if (typeof error === "object" && "response" in error) {
    // Custom wrapper edge cases
    const e = error as {
      response?: { status?: number; data?: { error?: string } };
      message?: string;
    };
    status = e.response?.status;
    errorMessage = e.response?.data?.error || e.message;
  } else if (error instanceof Error) {
    errorMessage = error.message;
    if (errorMessage.includes("Network") || errorMessage === "Failed to fetch") {
      return {
        type: "network",
        message: "Unable to connect to the server. Please check your internet connection.",
        canRetry: true,
      };
    }
  }

  if (status) {
    switch (status) {
      case 400:
        return {
          type: "validation",
          message: errorMessage || "Invalid request. Please check your input.",
          status,
          details,
          canRetry: false,
        };
      case 401:
        return {
          type: "unauthorized",
          message: "Your session has expired. Please log in again.",
          status,
          canRetry: false,
        };
      case 403:
        return {
          type: "forbidden",
          message: "You don't have permission to access this resource.",
          status,
          canRetry: false,
        };
      case 404:
        return {
          type: "not_found",
          message: errorMessage || "The requested resource was not found.",
          status,
          canRetry: false,
        };
      case 409:
        return {
          type: "conflict",
          message: errorMessage || "This resource already exists.",
          status,
          canRetry: false,
        };
      case 429:
        return {
          type: "rate_limit",
          message: "You're doing that too fast. Please wait a moment and try again.",
          status,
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
      default: {
        // Handle unmapped 4xx and 5xx safely
        const isClientError = status >= 400 && status < 500;
        return {
          type: isClientError ? "unknown" : "server",
          message: errorMessage || "An unexpected error occurred. Please try again.",
          status,
          canRetry: !isClientError,
        };
      }
    }
  }

  // Final fallback
  return {
    type: "unknown",
    message: errorMessage || "An unexpected error occurred.",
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
