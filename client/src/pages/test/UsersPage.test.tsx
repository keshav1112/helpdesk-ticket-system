import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import axios from "axios";
import { Role } from "core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithQueryClient } from "@/test/render";
import UsersPage from "../UsersPage";

const users = [
  {
    id: "1",
    name: "Alice Admin",
    email: "alice@example.com",
    role: Role.admin,
    createdAt: "2026-01-15T12:00:00.000Z",
  },
  {
    id: "2",
    name: "Bob Agent",
    email: "bob@example.com",
    role: Role.agent,
    createdAt: "2026-02-20T12:00:00.000Z",
  },
];

describe("UsersPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows a loading message while the request is pending", () => {
    vi.spyOn(axios, "get").mockReturnValue(new Promise(() => {}));
    renderWithQueryClient(<UsersPage />);

    expect(screen.getByRole("heading", { name: "Users" })).toBeInTheDocument();
    expect(screen.getByText("Loading users...")).toBeInTheDocument();
  });

  it("requests /api/users", async () => {
    const get = vi.spyOn(axios, "get").mockResolvedValue({ data: { users } });
    renderWithQueryClient(<UsersPage />);

    await screen.findByText("Alice Admin");
    expect(get).toHaveBeenCalledWith("/api/users");
  });

  it("renders a row per user with name, email, role and created date", async () => {
    vi.spyOn(axios, "get").mockResolvedValue({ data: { users } });
    renderWithQueryClient(<UsersPage />);

    const aliceRow = (await screen.findByText("Alice Admin")).closest("tr")!;
    expect(within(aliceRow).getByText("alice@example.com")).toBeInTheDocument();
    expect(within(aliceRow).getByText(Role.admin)).toBeInTheDocument();
    expect(
      within(aliceRow).getByText(
        new Date(users[0].createdAt).toLocaleDateString(),
      ),
    ).toBeInTheDocument();

    const bobRow = screen.getByText("Bob Agent").closest("tr")!;
    expect(within(bobRow).getByText("bob@example.com")).toBeInTheDocument();
    expect(within(bobRow).getByText(Role.agent)).toBeInTheDocument();

    expect(
      screen.getAllByRole("columnheader").map((h) => h.textContent),
    ).toEqual(["Name", "Email", "Role", "Created", "Actions"]);
    expect(screen.queryByText("Loading users...")).not.toBeInTheDocument();
  });

  it("shows an empty state when there are no users", async () => {
    vi.spyOn(axios, "get").mockResolvedValue({ data: { users: [] } });
    renderWithQueryClient(<UsersPage />);

    expect(await screen.findByText("No users found.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows an error alert when the request fails", async () => {
    vi.spyOn(axios, "get").mockRejectedValue(new Error("Network Error"));
    renderWithQueryClient(<UsersPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to load users.",
    );
    expect(screen.queryByText("Loading users...")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  describe("create user dialog", () => {
    async function openDialog() {
      vi.spyOn(axios, "get").mockResolvedValue({ data: { users } });
      renderWithQueryClient(<UsersPage />);
      await screen.findByText("Alice Admin");
      fireEvent.click(screen.getByRole("button", { name: "New user" }));
      return screen.findByRole("dialog", { name: "Create user" });
    }

    it("is hidden until the New user button is clicked", async () => {
      vi.spyOn(axios, "get").mockResolvedValue({ data: { users } });
      renderWithQueryClient(<UsersPage />);
      await screen.findByText("Alice Admin");

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("shows the dialog with name, email and password fields when the button is clicked", async () => {
      const dialog = await openDialog();

      expect(within(dialog).getByLabelText("Name")).toBeInTheDocument();
      expect(within(dialog).getByLabelText("Email")).toBeInTheDocument();
      expect(within(dialog).getByLabelText("Password")).toBeInTheDocument();
    });

    it("hides the dialog when the Escape key is pressed", async () => {
      await openDialog();

      fireEvent.keyDown(document.activeElement ?? document.body, {
        key: "Escape",
      });

      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
    });

    it("hides the dialog when clicking outside of it", async () => {
      await openDialog();
      const backdrop = document.querySelector(
        '[data-slot="dialog-overlay"]',
      ) as HTMLElement;

      fireEvent.pointerDown(backdrop);
      fireEvent.mouseDown(backdrop);
      fireEvent.pointerUp(backdrop);
      fireEvent.mouseUp(backdrop);
      fireEvent.click(backdrop);

      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
    });
  });

  describe("edit user", () => {
    it("shows an edit button on every row that opens the form with that user's data", async () => {
      vi.spyOn(axios, "get").mockResolvedValue({ data: { users } });
      renderWithQueryClient(<UsersPage />);
      await screen.findByText("Bob Agent");

      expect(screen.getAllByRole("button", { name: /^Edit / })).toHaveLength(2);

      fireEvent.click(screen.getByRole("button", { name: "Edit Bob Agent" }));

      const dialog = await screen.findByRole("dialog", { name: "Edit user" });
      expect(within(dialog).getByLabelText("Name")).toHaveValue("Bob Agent");
      expect(within(dialog).getByLabelText("Email")).toHaveValue(
        "bob@example.com",
      );
      expect(within(dialog).getByLabelText("Password")).toHaveValue("");
    });
  });
});
