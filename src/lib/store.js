import { createContext, useContext, useMemo } from "react";
import { useStored, uid } from "./storage";
import { DEFAULT_MODEL } from "./ai";

export const EMPTY_PROFILE = {
  name: "",
  university: "",
  faculty: "",
  gradYear: "",
  targetIndustries: "",
  targetJobs: "",
  axes: "",
  strengths: "",
  weaknesses: "",
  values: "",
  vision: "",
};

export const DEFAULT_SETTINGS = {
  apiKey: "",
  model: DEFAULT_MODEL,
  effort: "medium",
  webSearch: true,
  dark: false,
  speechRate: 1.05,
};

const StoreContext = createContext(null);

// 配列コレクション用の CRUD ヘルパー
function collection(setter) {
  return {
    add: (item) => {
      const now = new Date().toISOString();
      const full = { id: uid(), createdAt: now, updatedAt: now, ...item };
      setter((list) => [full, ...list]);
      return full;
    },
    update: (id, patch) =>
      setter((list) =>
        list.map((x) =>
          x.id === id ? { ...x, ...patch, updatedAt: new Date().toISOString() } : x
        )
      ),
    remove: (id) => setter((list) => list.filter((x) => x.id !== id)),
  };
}

export function StoreProvider({ children }) {
  const [profile, setProfile] = useStored("profile", EMPTY_PROFILE);
  const [episodes, setEpisodes] = useStored("episodes", []);
  const [lifeChart, setLifeChart] = useStored("lifeChart", []);
  const [companies, setCompanies] = useStored("companies", []);
  const [drafts, setDrafts] = useStored("drafts", []);
  const [interviewLogs, setInterviewLogs] = useStored("interviewLogs", []);
  const [events, setEvents] = useStored("events", []);
  const [settingsRaw, setSettings] = useStored("settings", DEFAULT_SETTINGS);
  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...settingsRaw }), [settingsRaw]);

  const value = useMemo(
    () => ({
      profile: { ...EMPTY_PROFILE, ...profile },
      setProfile,
      episodes,
      episodesApi: collection(setEpisodes),
      lifeChart,
      setLifeChart,
      companies,
      companiesApi: collection(setCompanies),
      drafts,
      draftsApi: collection(setDrafts),
      interviewLogs,
      logsApi: collection(setInterviewLogs),
      events,
      eventsApi: collection(setEvents),
      settings,
      updateSettings: (patch) => setSettings((s) => ({ ...s, ...patch })),
      replaceAll: (data) => {
        setProfile(data.profile || EMPTY_PROFILE);
        setEpisodes(data.episodes || []);
        setLifeChart(data.lifeChart || []);
        setCompanies(data.companies || []);
        setDrafts(data.drafts || []);
        setInterviewLogs(data.interviewLogs || []);
        setEvents(data.events || []);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile, episodes, lifeChart, companies, drafts, interviewLogs, events, settings]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);

export const companyName = (companies, id) =>
  companies.find((c) => c.id === id)?.name || "";
