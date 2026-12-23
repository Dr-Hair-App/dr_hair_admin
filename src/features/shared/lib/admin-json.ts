// Legacy admin endpoints return heterogeneous envelopes. Reject non-object JSON
// before passing the envelope to the existing per-screen mapping code.
export async function readAdminObject(response: Response): Promise<Record<string, any>> {
  try {
    const value: unknown = await response.json();
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, any> : {};
  } catch {
    return {};
  }
}
