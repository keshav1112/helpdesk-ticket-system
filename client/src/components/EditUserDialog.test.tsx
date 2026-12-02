import { fireEvent, screen, waitFor } from "@testing-library/react";
import axios, { AxiosError, type AxiosResponse } from "axios";
import { Role } from "core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithQueryClient } from "@/test/render";
import type { UserRow } from "@/types/user";
import EditUserDialog from "./EditUserDialog";

const user: UserRow = {
  id: "user-1",
  name: "Alice Admin",
  email: "alice@example.com",
  role: Role.agent,
  createdAt: "2026-01-15T12:00:00.000Z",
};

function setup() {
  const { queryClient } = renderWithQueryClient(<EditUserDialog user={user} />);
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  return { invalidate };
}

async function openForm() {
  fireEvent.click(screen.getByRole("button", { name: "Edit Alice Admin" }));
  return screen.findByRole("dialog", { name: "Edit user" });
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
}

describe("EditUserDialog", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is hidden until the edit button is clicked", () => {
    setup();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens the form populated with the user's data and an empty password", async () => {
    setup();
    await openForm();

    expect(screen.getByLabelText("Name")).toHaveValue("Alice Admin");
    expect(screen.getByLabelText("Email")).toHaveValue("alice@example.com");
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(
      screen.getByText("Leave blank to keep the current password."),
    ).toBeInTheDocument();
  });

  it("does not send a password when it is left blank", async () => {
    const patch = vi.spyOn(axios, "patch").mockResolvedValue({ data: {} });
    const { invalidate } = setup();
    await openForm();

    type("Name", "Alice Updated");
    submit();

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(patch).toHaveBeenCalledTimes(1);
    const [url, body] = patch.mock.calls[0];
    expect(url).toBe("/api/users/user-1");
    expect(body).toEqual({
      name: "Alice Updated",
      email: "alice@example.com",
      password: undefined,
    });
    expect(body).not.toHaveProperty("password", "");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["users"] });
  });

  it("sends the new password when one is provided", async () => {
    const patch = vi.spyOn(axios, "patch").mockResolvedValue({ data: {} });
    setup();
    await openForm();

    type("Password", "new-password-123");
    submit();

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(patch).toHaveBeenCalledWith("/api/users/user-1", {
      name: "Alice Admin",
      email: "alice@example.com",
      password: "new-password-123",
    });
  });

  it("rejects a password shorter than 8 characters", async () => {
    const patch = vi.spyOn(axios, "patch");
    setup();
    await openForm();

    type("Password", "short12");
    submit();

    expect(
      await screen.findByText("Password must be at least 8 characters"),
    ).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
  });

  it("applies the same name and email rules as create", async () => {
    const patch = vi.spyOn(axios, "patch");
    setup();
    await openForm();

    type("Name", "Al");
    type("Email", "not-an-email");
    submit();

    expect(
      await screen.findByText("Name must be at least 3 characters"),
    ).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
  });

  it("shows the server error and keeps the dialog open when the request fails", async () => {
    vi.spyOn(axios, "patch").mockRejectedValue(
      new AxiosError("Conflict", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 409,
        data: { error: "A user with this email already exists" },
      } as AxiosResponse),
    );
    setup();
    await openForm();

    type("Email", "taken@example.com");
    submit();

    expect(
      await screen.findByText("A user with this email already exists"),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("shows a generic error for non-API failures", async () => {
    vi.spyOn(axios, "patch").mockRejectedValue(new Error("boom"));
    setup();
    await openForm();

    submit();

    expect(
      await screen.findByText("Unable to update user. Please try again."),
    ).toBeInTheDocument();
  });

  it("discards unsaved changes when the dialog is closed and reopened", async () => {
    setup();
    await openForm();
    type("Name", "Something else");
    type("Password", "typed-password");

    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await openForm();

    expect(screen.getByLabelText("Name")).toHaveValue("Alice Admin");
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });
});
