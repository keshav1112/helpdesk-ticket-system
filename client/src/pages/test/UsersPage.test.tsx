import { screen, within } from "@testing-library/react";
import axios from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithQueryClient } from "@/test/render";
import UsersPage from "../UsersPage";

const users = [
  {
    id: "1",
    name: "Alice Admin",
    email: "alice@example.com",
    role: "admin",
    createdAt: "2026-01-15T12:00:00.000Z",
  },
  {
    id: "2",
    name: "Bob Agent",
    email: "bob@example.com",
    role: "agent",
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
    expect(within(aliceRow).getByText("admin")).toBeInTheDocument();
    expect(
      within(aliceRow).getByText(
        new Date(users[0].createdAt).toLocaleDateString(),
      ),
    ).toBeInTheDocument();

    const bobRow = screen.getByText("Bob Agent").closest("tr")!;
    expect(within(bobRow).getByText("bob@example.com")).toBeInTheDocument();
    expect(within(bobRow).getByText("agent")).toBeInTheDocument();

    expect(
      screen.getAllByRole("columnheader").map((h) => h.textContent),
    ).toEqual(["Name", "Email", "Role", "Created"]);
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
});
