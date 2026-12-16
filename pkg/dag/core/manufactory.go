package core

import (
	"cmp"
	"encoding/json"
	"slices"
	"strings"
)

// readonly
type Problem struct {
	Jobs     []*Job
	Machines []*Machine
}

type Manufactory struct {
	machines  []*Machine
	templates map[JobTemplateID]JobGraphTemplate
}

func NewManufactory(factoryConfig FactoryConfig) (*Manufactory, error) {
	f := &Manufactory{}
	var cfgErr FactoryConfigError

	if len(factoryConfig.MachineConfigs) == 0 {
		cfgErr.EmptyMachineConfigs = true
	}

	machineTypeSet := make(map[MachineType]struct{}, len(factoryConfig.MachineConfigs))

	// parse machines and build set of available MachineTypes
	var machineCounter int
	for i, mConf := range factoryConfig.MachineConfigs {
		mcErr := MachineConfigError{
			Index:       i,
			MachineType: mConf.Type,
			Name:        mConf.Name,
			Count:       mConf.Count,
		}
		if strings.TrimSpace(mConf.Name) == "" {
			mcErr.EmptyName = true
		}
		if mConf.Count <= 0 {
			mcErr.InvalidCount = true
		}
		if mcErr.HasErrors() {
			cfgErr.MachineConfigErrors = append(cfgErr.MachineConfigErrors, mcErr)
		}

		if mConf.Count > 0 {
			machineTypeSet[mConf.Type] = struct{}{}
			for j := 0; j < mConf.Count; j++ {
				machineCounter++
				m := NewMachine(MachineID(machineCounter), mConf.Type, mConf.Name)
				f.machines = append(f.machines, &m)
			}
		}
	}

	if len(factoryConfig.JobTemplates) == 0 {
		cfgErr.EmptyJobTemplates = true
	}

	jobTemplateIndices := make(map[JobTemplateID][]int, len(factoryConfig.JobTemplates))

	for i, jobTemplate := range factoryConfig.JobTemplates {
		jobTemplateIndices[jobTemplate.ID] = append(jobTemplateIndices[jobTemplate.ID], i)

		jtErr := JobTemplateError{
			Index:         i,
			JobTemplateID: jobTemplate.ID,
			Name:          jobTemplate.Name,
		}
		if strings.TrimSpace(jobTemplate.Name) == "" {
			jtErr.EmptyName = true
		}
		if len(jobTemplate.Ops) == 0 {
			jtErr.EmptyOps = true
		}

		// Inspect operations in deterministic map-key order.
		opKeys := make([]OpTemplateID, 0, len(jobTemplate.Ops))
		for k := range jobTemplate.Ops {
			opKeys = append(opKeys, k)
		}
		slices.Sort(opKeys)

		for _, mapKey := range opKeys {
			op := jobTemplate.Ops[mapKey]
			opErr := OpTemplateError{
				MapKey: mapKey,
				OpID:   op.ID,
				Name:   op.Name,
			}
			if mapKey != op.ID {
				opErr.IDMismatch = true
			}
			if strings.TrimSpace(op.Name) == "" {
				opErr.EmptyName = true
			}
			if op.ProcessingTime <= 0 {
				opErr.InvalidProcessingTime = true
				opErr.ProcessingTime = op.ProcessingTime
			}
			if _, ok := machineTypeSet[op.MachineType]; !ok {
				mt := op.MachineType
				opErr.MissingMachineType = &mt
			}
			if opErr.HasErrors() {
				jtErr.OpErrors = append(jtErr.OpErrors, opErr)
			}
		}

		topo := jobTemplate.analyzeOperationsTopology()
		jtErr.UnknownEdgeOps = topo.UnknownEdgeOps
		jtErr.DuplicateEdges = topo.DuplicateEdges
		jtErr.Cycles = topo.Cycles

		if jtErr.HasErrors() {
			cfgErr.JobTemplateErrors = append(cfgErr.JobTemplateErrors, jtErr)
		}
	}

	for id, indices := range jobTemplateIndices {
		if len(indices) > 1 {
			cfgErr.DuplicateJobTemplateIDs = append(cfgErr.DuplicateJobTemplateIDs, DuplicateJobTemplateIDError{
				JobTemplateID: id,
				Indices:       indices,
			})
		}
	}
	slices.SortFunc(cfgErr.DuplicateJobTemplateIDs, func(a, b DuplicateJobTemplateIDError) int {
		return cmp.Compare(a.JobTemplateID, b.JobTemplateID)
	})

	if cfgErr.HasErrors() {
		return nil, &cfgErr
	}

	f.templates = make(map[JobTemplateID]JobGraphTemplate, len(factoryConfig.JobTemplates))
	for _, jobTemplate := range factoryConfig.JobTemplates {
		f.templates[jobTemplate.ID] = jobTemplate
	}

	return f, nil
}

type OrderEntry struct {
	JobTemplateID
	Amount int
}

type Order []OrderEntry

type orderEntryDTO struct {
	JobTemplateID int `json:"job_template_id"`
	Amount        int `json:"amount"`
}

type orderDTO []orderEntryDTO

func (o Order) ToJSON() ([]byte, error) {
	dtos := make(orderDTO, len(o))
	for i, entry := range o {
		dtos[i] = orderEntryDTO{
			JobTemplateID: int(entry.JobTemplateID),
			Amount:        entry.Amount,
		}
	}
	return json.Marshal(dtos)
}

func OrderFromJSON(data []byte) (Order, error) {
	var dtos orderDTO
	if err := json.Unmarshal(data, &dtos); err != nil {
		return nil, err
	}

	order := make(Order, len(dtos))
	for i, dto := range dtos {
		order[i] = OrderEntry{
			JobTemplateID: JobTemplateID(dto.JobTemplateID),
			Amount:        dto.Amount,
		}
	}

	return order, nil
}

// NewProblem parses an Order against this Manufactory's templates and
// materializes an immutable Problem.
//
// If any invariant is violated (empty order, unknown job template IDs,
// non-positive amounts, or duplicate job template IDs), NewProblem collects
// all errors and returns *OrderError (inspectable via errors.As).
func (f *Manufactory) NewProblem(orders Order) (*Problem, error) {
	var orderErr OrderError

	if len(orders) == 0 {
		orderErr.EmptyOrder = true
	}

	templateIndices := make(map[JobTemplateID][]int, len(orders))

	for i, order := range orders {
		templateIndices[order.JobTemplateID] = append(templateIndices[order.JobTemplateID], i)

		entryErr := OrderEntryError{
			Index:         i,
			JobTemplateID: order.JobTemplateID,
			Amount:        order.Amount,
		}
		if _, ok := f.templates[order.JobTemplateID]; !ok {
			entryErr.UnknownJobTemplate = true
		}
		if order.Amount <= 0 {
			entryErr.InvalidAmount = true
		}
		if entryErr.HasErrors() {
			orderErr.EntryErrors = append(orderErr.EntryErrors, entryErr)
		}
	}

	for id, indices := range templateIndices {
		if len(indices) > 1 {
			orderErr.DuplicateJobTemplateIDs = append(orderErr.DuplicateJobTemplateIDs, DuplicateOrderJobTemplateError{
				JobTemplateID: id,
				Indices:       indices,
			})
		}
	}
	slices.SortFunc(orderErr.DuplicateJobTemplateIDs, func(a, b DuplicateOrderJobTemplateError) int {
		return cmp.Compare(a.JobTemplateID, b.JobTemplateID)
	})

	if orderErr.HasErrors() {
		return nil, &orderErr
	}

	jobs := f.createJobsFromOrders(orders)

	problem := Problem{
		Jobs:     jobs,
		Machines: f.machines,
	}
	return &problem, nil
}

func (f *Manufactory) createJobsFromOrders(orders []OrderEntry) []*Job {
	var jobs []*Job
	jobIDCounter := JobID(0)

	operationCounter := new(OpID)
	for _, order := range orders {
		template := f.templates[order.JobTemplateID]

		for i := 0; i < order.Amount; i++ {
			jobIDCounter++
			newJob := createJob(jobIDCounter, template, operationCounter)
			jobs = append(jobs, newJob)
		}
	}
	return jobs
}
