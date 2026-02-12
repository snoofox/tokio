import React from "react";
import { parseApiError, ParsedError, ErrorType } from "./types";
import { RateLimitError } from "./rate-limit-error";
import { NotFoundError } from "./notfound-error";
import { ServerError } from "./server-error";
import { NetworkError } from "./network-error";
import { FeatureDisabledError } from "./feature-error";
import { UnauthorizedError } from "./unauthorized-error";
import { router } from "expo-router";

export * from "./types";
export { RateLimitError } from "./rate-limit-error";
export { NotFoundError } from "./notfound-error";
export { ServerError } from "./server-error";
export { NetworkError } from "./network-error";
export { FeatureDisabledError } from "./feature-error";
export { UnauthorizedError } from "./unauthorized-error";

interface ErrorHandlerProps {
  error: unknown;
  onRetry?: () => void;
  onBack?: () => void;
}

export const ErrorHandler: React.FC<ErrorHandlerProps> = ({ error, onRetry, onBack }) => {
  const parsed: ParsedError = parseApiError(error);

  switch (parsed.type) {
    case "rate_limit":
      return <RateLimitError onRetry={onRetry} message={parsed.message} />;

    case "not_found":
      return (
        <NotFoundError
          message={parsed.message}
          onRetry={onRetry}
          onBack={onBack || (() => router.back())}
        />
      );

    case "network":
      return <NetworkError onRetry={onRetry} message={parsed.message} />;

    case "server":
      if (parsed.status === 503) {
        return (
          <FeatureDisabledError message={parsed.message} onBack={onBack || (() => router.back())} />
        );
      }
      return <ServerError onRetry={onRetry} message={parsed.message} />;

    case "unauthorized":
    case "forbidden":
      return (
        <UnauthorizedError
          title={parsed.type === "unauthorized" ? "Session Expired" : "Access Denied"}
          message={parsed.message}
          onAction={onBack || (() => router.replace("/login"))}
          actionLabel={parsed.type === "unauthorized" ? "Log in" : "Go back"}
        />
      );

    default:
      return <ServerError onRetry={onRetry} message={parsed.message} />;
  }
};

export function getErrorType(error: unknown): ErrorType {
  return parseApiError(error).type;
}
