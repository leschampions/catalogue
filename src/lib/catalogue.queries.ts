import { queryOptions } from "@tanstack/react-query";

import { getEvent, listEvents } from "./catalogue.functions";

export const eventsQueryOptions = queryOptions({
  queryKey: ["events"],
  queryFn: () => listEvents(),
});

export const eventQueryOptions = (id: string) =>
  queryOptions({
    queryKey: ["events", id],
    queryFn: () => getEvent({ data: { id } }),
  });
