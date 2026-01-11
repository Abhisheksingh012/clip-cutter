/**
 * Structured logging utility
 */

type LogLevel = "info" | "warn" | "error" | "debug";

interface LogContext {
  [key: string]: unknown;
}

class Logger {
  private formatMessage(
    level: LogLevel,
    message: string,
    context?: LogContext
  ): string {
    const timestamp = new Date().toISOString();
    const contextStr = context ? ` ${JSON.stringify(context)}` : "";
    return `[${timestamp}] [${level.toUpperCase()}] ${message}${contextStr}`;
  }

  info(message: string, context?: LogContext): void {
    console.log(this.formatMessage("info", message, context));
  }

  warn(message: string, errorOrContext?: unknown, context?: LogContext): void {
    let warnContext: LogContext = {};

    if (context) {
      warnContext = { ...context };
    }

    if (errorOrContext && !context) {
      if (
        errorOrContext instanceof Error ||
        typeof errorOrContext === "object"
      ) {
        if (errorOrContext instanceof Error) {
          warnContext = {
            error: {
              name: errorOrContext.name,
              message: errorOrContext.message,
              stack: errorOrContext.stack,
            },
          };
        } else {
          warnContext = errorOrContext as LogContext;
        }
      }
    } else if (errorOrContext && context) {
      warnContext = {
        ...context,
        error:
          errorOrContext instanceof Error
            ? {
                name: errorOrContext.name,
                message: errorOrContext.message,
                stack: errorOrContext.stack,
              }
            : errorOrContext,
      };
    }

    console.warn(this.formatMessage("warn", message, warnContext));
  }

  error(message: string, error?: unknown, context?: LogContext): void {
    const errorContext: LogContext = {
      ...context,
      error:
        error instanceof Error
          ? {
              name: error.name,
              message: error.message,
              stack: error.stack,
            }
          : error,
    };
    console.error(this.formatMessage("error", message, errorContext));
  }

  debug(message: string, context?: LogContext): void {
    if (process.env.NODE_ENV === "development") {
      console.debug(this.formatMessage("debug", message, context));
    }
  }
}

export const logger = new Logger();
