import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import { deleteDataset, fetchDatasets } from '../services/dataService';
import { getErrorMessage } from '../services/api';

const DatasetContext = createContext(null);
const SELECTED_KEY = 'synapse_selected_dataset';

export function DatasetProvider({ children }) {
  const { user } = useAuth();
  const [datasets, setDatasets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedDatasetId, setSelectedDatasetId] = useState(
    () => localStorage.getItem(SELECTED_KEY),
  );

  const selectDataset = useCallback((id) => {
    setSelectedDatasetId(id);
    if (id) localStorage.setItem(SELECTED_KEY, id);
    else localStorage.removeItem(SELECTED_KEY);
  }, []);

  const refreshDatasets = useCallback(async () => {
    if (!user) return [];
    setLoading(true);
    setError('');
    try {
      const data = await fetchDatasets();
      setDatasets(data);
      setSelectedDatasetId((current) => {
        if (current && data.some((dataset) => dataset.id === current)) return current;
        const next = data[0]?.id ?? null;
        if (next) localStorage.setItem(SELECTED_KEY, next);
        else localStorage.removeItem(SELECTED_KEY);
        return next;
      });
      return data;
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load your datasets.'));
      return [];
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) refreshDatasets();
    else {
      setDatasets([]);
      selectDataset(null);
    }
    // refreshDatasets/selectDataset are stable enough for this session flow.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const addDataset = useCallback(
    (dataset) => {
      setDatasets((current) => [dataset, ...current.filter((d) => d.id !== dataset.id)]);
      selectDataset(dataset.id);
    },
    [selectDataset],
  );

  const removeDataset = useCallback(
    async (id) => {
      await deleteDataset(id);
      setDatasets((current) => {
        const next = current.filter((dataset) => dataset.id !== id);
        if (selectedDatasetId === id) selectDataset(next[0]?.id ?? null);
        return next;
      });
    },
    [selectedDatasetId, selectDataset],
  );

  const selectedDataset = useMemo(
    () => datasets.find((dataset) => dataset.id === selectedDatasetId) ?? null,
    [datasets, selectedDatasetId],
  );

  return (
    <DatasetContext.Provider
      value={{
        datasets,
        loading,
        error,
        selectedDataset,
        selectedDatasetId,
        selectDataset,
        refreshDatasets,
        addDataset,
        removeDataset,
      }}
    >
      {children}
    </DatasetContext.Provider>
  );
}

export function useDatasets() {
  const context = useContext(DatasetContext);
  if (!context) throw new Error('useDatasets must be used inside <DatasetProvider>.');
  return context;
}
