package core

import (
	"cmp"
	"encoding/json"
	"slices"
	"time"
)

type (
	OpTemplateID  int
	JobTemplateID int
)

type OpTemplate struct {
	ID OpTemplateID

	Name           string
	MachineType    MachineType
	ProcessingTime time.Duration
}

type OpTemplateDependencyEdge struct {
	From OpTemplateID
	To   OpTemplateID
}

type JobGraphTemplate struct {
	ID JobTemplateID

	Name  string
	Ops   map[OpTemplateID]OpTemplate
	Edges []OpTemplateDependencyEdge
}

func InitJobTemplate(name string) JobGraphTemplate {
	return JobGraphTemplate{
		Name:  name,
		Ops:   make(map[OpTemplateID]OpTemplate),
		Edges: []OpTemplateDependencyEdge{},
	}
}

func (j *JobGraphTemplate) AddOpTemplate(opTemplate OpTemplate) {
	j.Ops[opTemplate.ID] = opTemplate
}

func (j *JobGraphTemplate) AddEdge(from, to OpTemplateID) {
	j.Edges = append(j.Edges, OpTemplateDependencyEdge{from, to})
}

type topologyAnalysis struct {
	UnknownEdgeOps []UnknownEdgeOpError
	DuplicateEdges []DuplicateEdgeError
	Cycles         [][]OpTemplateID
}

func (t *JobGraphTemplate) analyzeOperationsTopology() topologyAnalysis {
	var res topologyAnalysis

	edgeOccurrences := make(map[OpTemplateDependencyEdge][]int, len(t.Edges))
	adj := make(map[OpTemplateID][]OpTemplateID, len(t.Ops))
	selfLoops := make(map[OpTemplateID]bool)

	for i, edge := range t.Edges {
		edgeOccurrences[edge] = append(edgeOccurrences[edge], i)

		_, fromExists := t.Ops[edge.From]
		_, toExists := t.Ops[edge.To]
		if !fromExists || !toExists {
			res.UnknownEdgeOps = append(res.UnknownEdgeOps, UnknownEdgeOpError{
				EdgeIndex:   i,
				From:        edge.From,
				To:          edge.To,
				MissingFrom: !fromExists,
				MissingTo:   !toExists,
			})
			continue
		}

		if edge.From == edge.To {
			selfLoops[edge.From] = true
		}

		if len(edgeOccurrences[edge]) == 1 {
			adj[edge.From] = append(adj[edge.From], edge.To)
		}
	}

	for edge, indices := range edgeOccurrences {
		if len(indices) > 1 {
			res.DuplicateEdges = append(res.DuplicateEdges, DuplicateEdgeError{
				From:        edge.From,
				To:          edge.To,
				EdgeIndices: indices,
			})
		}
	}
	slices.SortFunc(res.DuplicateEdges, func(a, b DuplicateEdgeError) int {
		return cmp.Compare(a.EdgeIndices[0], b.EdgeIndices[0])
	})

	nodes := make([]OpTemplateID, 0, len(t.Ops))
	for id := range t.Ops {
		nodes = append(nodes, id)
	}
	slices.Sort(nodes)
	for id := range adj {
		slices.Sort(adj[id])
	}

	res.Cycles = findCyclicSCCs(nodes, adj, selfLoops)

	return res
}

func findCyclicSCCs(
	nodes []OpTemplateID,
	adj map[OpTemplateID][]OpTemplateID,
	selfLoops map[OpTemplateID]bool,
) [][]OpTemplateID {
	var (
		nextIndex int
		indices   = make(map[OpTemplateID]int, len(nodes))
		lowlink   = make(map[OpTemplateID]int, len(nodes))
		onStack   = make(map[OpTemplateID]bool, len(nodes))
		stack     = make([]OpTemplateID, 0, len(nodes))
		cycles    [][]OpTemplateID
	)

	var strongConnect func(v OpTemplateID)
	strongConnect = func(v OpTemplateID) {
		indices[v] = nextIndex
		lowlink[v] = nextIndex
		nextIndex++
		stack = append(stack, v)
		onStack[v] = true

		for _, w := range adj[v] {
			if _, visited := indices[w]; !visited {
				strongConnect(w)
				if lowlink[w] < lowlink[v] {
					lowlink[v] = lowlink[w]
				}
			} else if onStack[w] {
				if indices[w] < lowlink[v] {
					lowlink[v] = indices[w]
				}
			}
		}

		if lowlink[v] == indices[v] {
			var scc []OpTemplateID
			for {
				w := stack[len(stack)-1]
				stack = stack[:len(stack)-1]
				onStack[w] = false
				scc = append(scc, w)
				if w == v {
					break
				}
			}

			if len(scc) > 1 || (len(scc) == 1 && selfLoops[scc[0]]) {
				slices.Sort(scc)
				cycles = append(cycles, scc)
			}
		}
	}

	for _, v := range nodes {
		if _, visited := indices[v]; !visited {
			strongConnect(v)
		}
	}

	slices.SortFunc(cycles, func(a, b []OpTemplateID) int {
		return cmp.Compare(a[0], b[0])
	})

	return cycles
}

// allow machines with different names, but equal types
type MachineConfigEntry struct {
	Type  MachineType
	Name  string
	Count int
}

type FactoryConfig struct {
	MachineConfigs []MachineConfigEntry
	JobTemplates   []JobGraphTemplate
}

type factoryConfigDTO struct {
	Machines     []machineConfigDTO `json:"machines"`
	JobTemplates []jobTemplateDTO   `json:"job_templates"`
}

type machineConfigDTO struct {
	TypeID   int    `json:"type_id"`
	TypeName string `json:"type_name"`
	Count    int    `json:"count"`
}

type jobTemplateDTO struct {
	ID         int                    `json:"id"`
	Name       string                 `json:"name"`
	Operations []operationTemplateDTO `json:"operations"`
	Edges      []edgeDTO              `json:"edges"`
}

type edgeDTO struct {
	FromOpID int `json:"from_op_id"`
	ToOpID   int `json:"to_op_id"`
}

type operationTemplateDTO struct {
	ID             int    `json:"id"`
	Name           string `json:"name"`
	MachineType    int    `json:"machine_type"`
	ProcessingTime string `json:"processing_time"`
}

func (fc *FactoryConfig) ToJSON() ([]byte, error) {
	dto := factoryConfigDTO{
		Machines:     make([]machineConfigDTO, len(fc.MachineConfigs)),
		JobTemplates: make([]jobTemplateDTO, len(fc.JobTemplates)),
	}

	for i, m := range fc.MachineConfigs {
		dto.Machines[i] = machineConfigDTO{
			TypeID:   int(m.Type),
			TypeName: m.Name,
			Count:    m.Count,
		}
	}

	for i, jt := range fc.JobTemplates {
		ops := make([]operationTemplateDTO, 0, len(jt.Ops))
		for _, op := range jt.Ops {
			ops = append(ops, operationTemplateDTO{
				ID:             int(op.ID),
				Name:           op.Name,
				MachineType:    int(op.MachineType),
				ProcessingTime: op.ProcessingTime.String(),
			})
		}

		edges := make([]edgeDTO, len(jt.Edges))
		for j, e := range jt.Edges {
			edges[j] = edgeDTO{
				FromOpID: int(e.From),
				ToOpID:   int(e.To),
			}
		}

		dto.JobTemplates[i] = jobTemplateDTO{
			ID:         int(jt.ID),
			Name:       jt.Name,
			Operations: ops,
			Edges:      edges,
		}
	}

	return json.Marshal(dto)
}

func FromJSON(data []byte) (FactoryConfig, error) {
	var dto factoryConfigDTO
	if err := json.Unmarshal(data, &dto); err != nil {
		return FactoryConfig{}, err
	}

	machineConfigs := make([]MachineConfigEntry, len(dto.Machines))
	for i, m := range dto.Machines {
		machineConfigs[i] = MachineConfigEntry{
			Type:  MachineType(m.TypeID),
			Name:  m.TypeName,
			Count: m.Count,
		}
	}

	jobTemplates := make([]JobGraphTemplate, len(dto.JobTemplates))
	for i, jtDTO := range dto.JobTemplates {
		jt := JobGraphTemplate{
			ID:    JobTemplateID(jtDTO.ID),
			Name:  jtDTO.Name,
			Ops:   make(map[OpTemplateID]OpTemplate),
			Edges: make([]OpTemplateDependencyEdge, len(jtDTO.Edges)),
		}

		for _, opDTO := range jtDTO.Operations {
			dur, err := time.ParseDuration(opDTO.ProcessingTime)
			if err != nil {
				return FactoryConfig{}, err
			}
			opID := OpTemplateID(opDTO.ID)
			jt.Ops[opID] = OpTemplate{
				ID:             opID,
				Name:           opDTO.Name,
				MachineType:    MachineType(opDTO.MachineType),
				ProcessingTime: dur,
			}
		}

		for j, eDTO := range jtDTO.Edges {
			jt.Edges[j] = OpTemplateDependencyEdge{
				From: OpTemplateID(eDTO.FromOpID),
				To:   OpTemplateID(eDTO.ToOpID),
			}
		}

		jobTemplates[i] = jt
	}

	return FactoryConfig{
		MachineConfigs: machineConfigs,
		JobTemplates:   jobTemplates,
	}, nil
}
