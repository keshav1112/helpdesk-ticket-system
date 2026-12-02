import { fireEvent, screen, waitFor } from "@testing-library/react";
import axios, { AxiosError, type AxiosResponse } from "axios";
import { Role } from "core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithQueryClient } from "@/test/render";
import type { UserRow } from "@/types/user";
import DeleteUserDialog from "./DeleteUserDialog";

const user: UserRow = {
  id: "user-1",
  name: "Bob Agent",
  email: "bob@example.com",
  role: Role.agent,
  createdAt: "2026-01-15T12:00:00.000Z",
};

function setup() {
  const { queryClient } = renderWithQueryClient(
    <DeleteUserDialog user={user} />,
  );
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  return { invalidate };
}

async function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: "Delete Bob Agent" }));
  return screen.findByRole("alertdialog", { name: "Delete user?" });
}

function confirm() {
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
}

describe("DeleteUserDialog", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks for confirmation before deleting", async () => {
    const del = vi.spyOn(axios, "delete");
    setup();

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await openDialog();

    expect(screen.getByText(/Bob Agent \(bob@example\.com\)/)).toBeInTheDocument();
    expect(del).not.toHaveBeenCalled();
  });

  it("does nothing when cancelled", async () => {
    const del = vi.spyOn(axios, "delete");
    setup();
    await openDialog();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(del).not.toHaveBeenCalled();
  });

  it("deletes the user, refreshes the list and closes on confirm", async () => {
    const del = vi
      .spyOn(axios, "delete")
      .mockResolvedValue({ status: 204, data: "" });
    const { invalidate } = setup();
    await openDialog();

    confirm();

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(del).toHaveBeenCalledExactlyOnceWith("/api/users/user-1");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["users"] });
  });

  it("shows the server error and keeps the dialog open when the request fails", async () => {
    vi.spyOn(axios, "delete").mockRejectedValue(
      new AxiosError("Forbidden", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 403,
        data: { error: "Admin users cannot be deleted" },
      } as AxiosResponse),
    );
    setup();
    await openDialog();

    confirm();

    expect(
      await screen.findByText("Admin users cannot be deleted"),
    ).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("shows a generic error for non-API failures and clears it on reopen", async () => {
    vi.spyOn(axios, "delete").mockRejectedValue(new Error("boom"));
    setup();
    await openDialog();

    confirm();
    expect(
      await screen.findByText("Unable to delete user. Please try again."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    await openDialog();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
