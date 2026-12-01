import { fireEvent, screen, waitFor } from "@testing-library/react";
import axios, { AxiosError, type AxiosResponse } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithQueryClient } from "@/test/render";
import CreateUserDialog from "./CreateUserDialog";

function setup() {
  const { queryClient } = renderWithQueryClient(<CreateUserDialog />);
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  return { invalidate };
}

async function openForm() {
  fireEvent.click(screen.getByRole("button", { name: "New user" }));
  await screen.findByRole("dialog", { name: "Create user" });
}

function fill(values: { name?: string; email?: string; password?: string }) {
  if (values.name !== undefined)
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: values.name },
    });
  if (values.email !== undefined)
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: values.email },
    });
  if (values.password !== undefined)
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: values.password },
    });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Create user" }));
}

describe("CreateUserDialog form", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows required errors and does not post when submitted empty", async () => {
    const post = vi.spyOn(axios, "post");
    setup();
    await openForm();

    submit();

    expect(
      await screen.findByText("Name must be at least 3 characters"),
    ).toBeInTheDocument();
    expect(screen.getByText("Email is required")).toBeInTheDocument();
    expect(
      screen.getByText("Password must be at least 8 characters"),
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("rejects a name under 3 characters", async () => {
    const post = vi.spyOn(axios, "post");
    setup();
    await openForm();

    fill({ name: "Al", email: "al@example.com", password: "password123" });
    submit();

    expect(
      await screen.findByText("Name must be at least 3 characters"),
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("rejects an invalid email", async () => {
    const post = vi.spyOn(axios, "post");
    setup();
    await openForm();

    fill({ name: "Alice", email: "not-an-email", password: "password123" });
    submit();

    expect(
      await screen.findByText("Enter a valid email address"),
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("rejects a password under 8 characters", async () => {
    const post = vi.spyOn(axios, "post");
    setup();
    await openForm();

    fill({ name: "Alice", email: "alice@example.com", password: "short12" });
    submit();

    expect(
      await screen.findByText("Password must be at least 8 characters"),
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("posts the values, refreshes the users list and closes the dialog on success", async () => {
    const post = vi
      .spyOn(axios, "post")
      .mockResolvedValue({ data: { user: { id: "1" } }, status: 201 });
    const { invalidate } = setup();
    await openForm();

    fill({
      name: "  Alice  ",
      email: "Alice@Example.com",
      password: "password123",
    });
    submit();

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    // Values are trimmed / lowercased by the shared schema.
    expect(post).toHaveBeenCalledWith("/api/users", {
      name: "Alice",
      email: "alice@example.com",
      password: "password123",
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["users"] });
  });

  it("clears the form when the dialog is reopened after success", async () => {
    vi.spyOn(axios, "post").mockResolvedValue({ data: {}, status: 201 });
    setup();
    await openForm();
    fill({
      name: "Alice",
      email: "alice@example.com",
      password: "password123",
    });
    submit();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    await openForm();

    expect(screen.getByLabelText("Name")).toHaveValue("");
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it("shows the server error and keeps the dialog open when the request fails", async () => {
    vi.spyOn(axios, "post").mockRejectedValue(
      new AxiosError("Conflict", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 409,
        data: { error: "A user with this email already exists" },
      } as AxiosResponse),
    );
    setup();
    await openForm();

    fill({
      name: "Alice",
      email: "alice@example.com",
      password: "password123",
    });
    submit();

    expect(
      await screen.findByText("A user with this email already exists"),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("shows a generic error for non-API failures", async () => {
    vi.spyOn(axios, "post").mockRejectedValue(new Error("boom"));
    setup();
    await openForm();

    fill({
      name: "Alice",
      email: "alice@example.com",
      password: "password123",
    });
    submit();

    expect(
      await screen.findByText("Unable to create user. Please try again."),
    ).toBeInTheDocument();
  });
});
