import React from "react";
import axios from "axios";
import { RateLimitError } from "./rate-limit-error";
import { NotFoundError } from "./notfound-error";
import { ServerError } from "./server-error";
import { NetworkError } from "./network-error";
import { FeatureDisabledError } from "./feature-error";
import { UnauthorizedError } from "./unauthorized-error";
import { UnexpectedError, UnexpectedErrorClass } from "./unexpected-error";
import { router } from "expo-router";

interface ErrorHandlerProps {
  error: unknown;
  onRetry?: () => void;
  onBack?: () => void;
}

export const ErrorHandler: React.FC<ErrorHandlerProps> = ({ error, onRetry, onBack }) => {
  const isNetwork =
    axios.isAxiosError(error) &&
    (error.code === "ERR_NETWORK" || error.message === "Network Error");

  if (isNetwork) {
    return <NetworkError onRetry={onRetry} />;
  }

  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  const message = axios.isAxiosError(error)
    ? error.response?.data?.error || error.response?.data?.message || error.message
    : error instanceof Error
      ? error.message
      : "An unexpected error occurred.";

  if (
    error instanceof UnexpectedErrorClass ||
    (error instanceof Error && error.name === "UnexpectedError")
  ) {
    return (
      <UnexpectedError
        message={message}
        onRetry={onRetry}
        onBack={onBack || (() => router.back())}
      />
    );
  }

  if (status === 429) {
    return <RateLimitError onRetry={onRetry} message={message} />;
  }

  if (status === 404) {
    return (
      <NotFoundError message={message} onRetry={onRetry} onBack={onBack || (() => router.back())} />
    );
  }

  if (status === 503) {
    return <FeatureDisabledError message={message} onBack={onBack || (() => router.back())} />;
  }

  if (status === 401 || status === 403) {
    return (
      <UnauthorizedError
        title={status === 401 ? "Session Expired" : "Access Denied"}
        message={message}
        onAction={onBack || (() => router.replace("/login"))}
        actionLabel={status === 401 ? "Log in" : "Go back"}
      />
    );
  }

  return <ServerError onRetry={onRetry} message={message} />;
};

export { ServerError } from "./server-error";
export { NetworkError } from "./network-error";
export { NotFoundError } from "./notfound-error";
export { RateLimitError } from "./rate-limit-error";
export { UnauthorizedError } from "./unauthorized-error";
export { FeatureDisabledError } from "./feature-error";
export { UnexpectedError, UnexpectedErrorClass } from "./unexpected-error";

