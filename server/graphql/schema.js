const typeDefs = /* GraphQL */ `
  type User {
    id: Int!
    email: String!
    role: String!
  }

  type Note {
    id: Int!
    title: String!
    text: String!
    sharedWithEmails: [String!]!
    createdByUserId: Int!
    createdByEmail: String!
  }

  type AuthPayload {
    message: String!
    user: User!
  }

  type Query {
    me: User
    notes: [Note!]!
    adminMessage: String!
    adminUsers: [User!]!
  }

  type Mutation {
    register(email: String!, password: String!, role: String): AuthPayload!
    login(email: String!, password: String!): AuthPayload!
    logout: String!
    createNote(
      title: String!
      text: String!
      sharedWithEmails: [String!]
    ): Note!
  }
`;

module.exports = {
  typeDefs,
};
