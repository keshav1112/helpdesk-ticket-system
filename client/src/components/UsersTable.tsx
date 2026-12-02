import axios from "axios";
import { Role } from "core";
import { useQuery } from "@tanstack/react-query";
import DeleteUserDialog from "@/components/DeleteUserDialog";
import EditUserDialog from "@/components/EditUserDialog";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { UserRow } from "@/types/user";

export default function UsersTable() {
  const { data: users, isError: error } = useQuery({
    queryKey: ["users"],
    queryFn: async () => {
      const { data } = await axios.get<{ users: UserRow[] }>("/api/users");
      return data.users;
    },
  });

  if (error) {
    return (
      <p role="alert" className="mt-4 text-destructive">
        Failed to load users.
      </p>
    );
  }
  if (users === undefined) {
    return <p className="mt-4 text-muted-foreground">Loading users...</p>;
  }
  if (users.length === 0) {
    return <p className="mt-4 text-muted-foreground">No users found.</p>;
  }

  return (
    <Table className="mt-4">
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Email</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>Created</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((user) => (
          <TableRow key={user.id}>
            <TableCell className="font-medium">{user.name}</TableCell>
            <TableCell>{user.email}</TableCell>
            <TableCell>
              <Badge
                variant={user.role === Role.admin ? "default" : "secondary"}
              >
                {user.role}
              </Badge>
            </TableCell>
            <TableCell>
              {new Date(user.createdAt).toLocaleDateString()}
            </TableCell>
            <TableCell className="text-right">
              <EditUserDialog user={user} />
              {user.role !== Role.admin && <DeleteUserDialog user={user} />}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
