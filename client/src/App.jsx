import { gql } from "@apollo/client";
import { useApolloClient } from "@apollo/client/react";
import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";

const SESSION_USER_QUERY = gql`
  query SessionUser {
    me {
      id
      email
      role
    }
  }
`;

const LOGIN_MUTATION = gql`
  mutation Login($email: String!, $password: String!) {
    login(email: $email, password: $password) {
      user {
        id
        email
        role
      }
    }
  }
`;

const NOTES_QUERY = gql`
  query Notes {
    notes {
      id
      title
      text
      sharedWithEmails
      createdByUserId
      createdByEmail
    }
  }
`;

const CREATE_NOTE_MUTATION = gql`
  mutation CreateNote(
    $title: String!
    $text: String!
    $sharedWithEmails: [String!]
  ) {
    createNote(title: $title, text: $text, sharedWithEmails: $sharedWithEmails) {
      id
      title
      text
      sharedWithEmails
      createdByUserId
      createdByEmail
    }
  }
`;

const LOGOUT_MUTATION = gql`
  mutation Logout {
    logout
  }
`;

const ADMIN_USERS_QUERY = gql`
  query AdminUsers {
    adminUsers {
      id
      email
      role
    }
  }
`;

function useAuth() {
  const client = useApolloClient();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadSession() {
      try {
        const { data } = await client.query({
          query: SESSION_USER_QUERY,
          fetchPolicy: "network-only",
        });
        setUser(data.me);
      } catch (_error) {
        setUser(null);
      } finally {
        setLoading(false);
      }
    }

    loadSession();
  }, [client]);

  return { user, setUser, loading };
}

function ProtectedRoute({ user, loading, children }) {
  if (loading) return <p>Checking session...</p>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function AdminRoute({ user, loading, children }) {
  if (loading) return <p>Checking session...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "admin") return <Navigate to="/" replace />;
  return children;
}

function LoginPage({ user, onLoginSuccess }) {
  const client = useApolloClient();
  const navigate = useNavigate();
  const [email, setEmail] = useState("alice@example.com");
  const [password, setPassword] = useState("Test#1234");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const { data } = await client.mutate({
        mutation: LOGIN_MUTATION,
        variables: { email, password },
      });
      onLoginSuccess(data.login.user);
      navigate("/", { replace: true });
    } catch (requestError) {
      setError(requestError.message || "Could not reach server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main>
      <h1>Login</h1>
      <p>Sign in to access the notes app.</p>

      <form onSubmit={handleSubmit}>
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />

        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />

        {error ? <p className="error">{error}</p> : null}
        <button type="submit" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
}

function NotesPage({ user, onLogout }) {
  const client = useApolloClient();
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [sharedWith, setSharedWith] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function loadNotes() {
    try {
      setError("");
      const { data } = await client.query({
        query: NOTES_QUERY,
        fetchPolicy: "network-only",
      });
      setNotes(data.notes || []);
    } catch (requestError) {
      setError(requestError.message || "Could not reach notes API.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotes();
  }, [client]);

  async function handleCreateNote(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    const sharedWithEmails = sharedWith
      .split(",")
      .map((email) => email.trim())
      .filter(Boolean);

    try {
      const { data } = await client.mutate({
        mutation: CREATE_NOTE_MUTATION,
        variables: {
          title,
          text,
          sharedWithEmails,
        },
      });

      setTitle("");
      setText("");
      setSharedWith("");
      setNotes((currentNotes) => [data.createNote, ...currentNotes]);
    } catch (requestError) {
      setError(requestError.message || "Could not reach server.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await client.mutate({ mutation: LOGOUT_MUTATION });
    await client.clearStore();
    onLogout();
  }

  return (
    <main>
      <h1>Notes</h1>
      <p>Logged in as {user.email}</p>
      {user.role === "admin" ? (
        <p>
          <Link to="/admin">Go to admin page</Link>
        </p>
      ) : null}
      <form onSubmit={handleCreateNote}>
        <label htmlFor="title">Title</label>
        <input
          id="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
        />

        <label htmlFor="text">Text</label>
        <textarea
          id="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={4}
          required
        />

        <label htmlFor="sharedWith">Shared with (comma-separated emails)</label>
        <input
          id="sharedWith"
          type="text"
          value={sharedWith}
          onChange={(event) => setSharedWith(event.target.value)}
          placeholder="bob@example.com, cathy@example.com"
        />

        <button type="submit" disabled={submitting}>
          {submitting ? "Saving..." : "Add note"}
        </button>
      </form>

      {error ? <p className="error">{error}</p> : null}

      {loading ? <p>Loading notes...</p> : null}
      {!loading && notes.length === 0 ? (
        <p>No notes yet. Create your first one.</p>
      ) : null}
      {notes.length > 0 ? (
        <section className="notes-list">
          {notes.map((note) => (
            <article key={note.id} className="note-card">
              <h2>{note.title}</h2>
              <p>{note.text}</p>
              <p className="meta">Created by userId: {note.createdByUserId}</p>
              <p className="meta">
                Shared with:{" "}
                {note.sharedWithEmails.length > 0
                  ? note.sharedWithEmails.join(", ")
                  : "nobody"}
              </p>
            </article>
          ))}
        </section>
      ) : null}
      <button onClick={handleLogout}>Logout</button>
    </main>
  );
}

function AdminPage() {
  const client = useApolloClient();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadUsers() {
      try {
        const { data } = await client.query({
          query: ADMIN_USERS_QUERY,
          fetchPolicy: "network-only",
        });
        setUsers(data.adminUsers || []);
      } catch (requestError) {
        setError(requestError.message || "Could not reach admin API.");
      } finally {
        setLoading(false);
      }
    }

    loadUsers();
  }, [client]);

  return (
    <main>
      <h1>Admin</h1>
      <p>
        <Link to="/">Back to notes</Link>
      </p>
      {error ? <p className="error">{error}</p> : null}
      {loading ? <p>Loading users...</p> : null}
      {!loading && !error ? (
        <section className="users-list">
          {users.map((listedUser) => (
            <article key={listedUser.id} className="user-card">
              <p>
                <strong>{listedUser.email}</strong>
              </p>
              <p className="meta">
                userId: {listedUser.id} | role: {listedUser.role}
              </p>
            </article>
          ))}
        </section>
      ) : null}
    </main>
  );
}

export default function App() {
  const { user, setUser, loading } = useAuth();

  return (
    <Routes>
      <Route
        path="/login"
        element={<LoginPage user={user} onLoginSuccess={setUser} />}
      />
      <Route
        path="/"
        element={
          <ProtectedRoute user={user} loading={loading}>
            <NotesPage user={user} onLogout={() => setUser(null)} />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <AdminRoute user={user} loading={loading}>
            <AdminPage />
          </AdminRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
