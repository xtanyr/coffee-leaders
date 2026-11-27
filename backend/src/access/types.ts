export interface AccessConfig {
  /** The shared code word people type to get in. */
  code: string;
  /** Secret used to sign the "remember this device" cookie. */
  secret: string;
  /** Mark the cookie Secure (use behind HTTPS). */
  secureCookie: boolean;
  /** Trust X-Forwarded-For from one proxy hop on another machine. A proxy on this machine is always trusted. */
  trustProxy: boolean;
  /** Wrong attempts allowed per IP per window. Default 5. */
  maxFailures?: number;
  /** Length of the attempt window in ms. Default 15 minutes. */
  windowMs?: number;
}
