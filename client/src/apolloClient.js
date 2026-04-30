import { ApolloClient, InMemoryCache, createHttpLink } from "@apollo/client";

const API_BASE_URL = "http://localhost:3000";

const httpLink = createHttpLink({
  uri: `${API_BASE_URL}/graphql`,
  credentials: "include",
});

const apolloClient = new ApolloClient({
  link: httpLink,
  cache: new InMemoryCache(),
});

export default apolloClient;
