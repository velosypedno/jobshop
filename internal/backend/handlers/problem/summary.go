package problem

import (
	"fmt"
	"sort"
	"time"

	"github.com/velosypedno/jobshop/pkg/dag/core"
)

type machineTypeSummaryItem struct {
	MachineType                core.MachineType `json:"machine_type"`
	MachineName                string           `json:"machine_name"`
	MachinesCount              int              `json:"machines_count"`
	OperationsCount            int              `json:"operations_count"`
	TotalProcessingTimeSeconds float64          `json:"total_processing_time_seconds"`
	TotalProcessingTimeDisplay string           `json:"total_processing_time_display"`
}

type jobNameSummaryItem struct {
	Name                       string  `json:"name"`
	JobsCount                  int     `json:"jobs_count"`
	OperationsPerJob           int     `json:"operations_per_job"`
	TotalOperations            int     `json:"total_operations"`
	TotalProcessingTimeSeconds float64 `json:"total_processing_time_seconds"`
	TotalProcessingTimeDisplay string  `json:"total_processing_time_display"`
}

type problemSummary struct {
	JobsCount                  int                      `json:"jobs_count"`
	OperationsCount            int                      `json:"operations_count"`
	MachinesCount              int                      `json:"machines_count"`
	MachineTypesCount          int                      `json:"machine_types_count"`
	TotalProcessingTimeSeconds float64                  `json:"total_processing_time_seconds"`
	TotalProcessingTimeDisplay string                   `json:"total_processing_time_display"`
	ByMachineType              []machineTypeSummaryItem `json:"by_machine_type"`
	ByJobName                  []jobNameSummaryItem     `json:"by_job_name"`
}

func formatDurationDisplay(d time.Duration) string {
	if d <= 0 {
		return "0s"
	}
	totalSec := int64(d.Seconds())
	h := totalSec / 3600
	m := (totalSec % 3600) / 60
	s := totalSec % 60

	if h > 0 {
		if s > 0 {
			return fmt.Sprintf("%dh %dm %ds", h, m, s)
		}
		if m > 0 {
			return fmt.Sprintf("%dh %dm", h, m)
		}
		return fmt.Sprintf("%dh", h)
	}
	if m > 0 {
		if s > 0 {
			return fmt.Sprintf("%dm %ds", m, s)
		}
		return fmt.Sprintf("%dm", m)
	}
	return fmt.Sprintf("%ds", s)
}

func computeProblemSummary(p core.Problem) problemSummary {
	type machineAcc struct {
		name      string
		machines  int
		ops       int
		totalWork time.Duration
	}
	machineMap := make(map[core.MachineType]*machineAcc)
	for _, m := range p.Machines {
		acc, ok := machineMap[m.Type]
		if !ok {
			acc = &machineAcc{name: m.Name}
			machineMap[m.Type] = acc
		}
		if acc.name == "" && m.Name != "" {
			acc.name = m.Name
		}
		acc.machines++
	}

	type jobAcc struct {
		jobsCount int
		opsPerJob int
		totalOps  int
		totalWork time.Duration
	}
	jobMap := make(map[string]*jobAcc)

	totalOps := 0
	var totalWork time.Duration

	for _, job := range p.Jobs {
		jobOpsCount := len(job.Ops)
		totalOps += jobOpsCount

		var jobWork time.Duration
		for _, op := range job.Ops {
			jobWork += op.ProcessingTime
			totalWork += op.ProcessingTime

			acc, ok := machineMap[op.MachineType]
			if !ok {
				acc = &machineAcc{}
				machineMap[op.MachineType] = acc
			}
			acc.ops++
			acc.totalWork += op.ProcessingTime
		}

		name := job.Name
		if name == "" {
			name = "Unnamed Job"
		}
		jAcc, ok := jobMap[name]
		if !ok {
			jAcc = &jobAcc{opsPerJob: jobOpsCount}
			jobMap[name] = jAcc
		}
		jAcc.jobsCount++
		jAcc.totalOps += jobOpsCount
		jAcc.totalWork += jobWork
	}

	machineTypes := make([]core.MachineType, 0, len(machineMap))
	for mt := range machineMap {
		machineTypes = append(machineTypes, mt)
	}
	sort.Slice(machineTypes, func(i, j int) bool { return machineTypes[i] < machineTypes[j] })

	byMachine := make([]machineTypeSummaryItem, 0, len(machineTypes))
	for _, mt := range machineTypes {
		acc := machineMap[mt]
		byMachine = append(byMachine, machineTypeSummaryItem{
			MachineType:                mt,
			MachineName:                acc.name,
			MachinesCount:              acc.machines,
			OperationsCount:            acc.ops,
			TotalProcessingTimeSeconds: acc.totalWork.Seconds(),
			TotalProcessingTimeDisplay: formatDurationDisplay(acc.totalWork),
		})
	}

	jobNames := make([]string, 0, len(jobMap))
	for name := range jobMap {
		jobNames = append(jobNames, name)
	}
	sort.Strings(jobNames)

	byJob := make([]jobNameSummaryItem, 0, len(jobNames))
	for _, name := range jobNames {
		acc := jobMap[name]
		byJob = append(byJob, jobNameSummaryItem{
			Name:                       name,
			JobsCount:                  acc.jobsCount,
			OperationsPerJob:           acc.opsPerJob,
			TotalOperations:            acc.totalOps,
			TotalProcessingTimeSeconds: acc.totalWork.Seconds(),
			TotalProcessingTimeDisplay: formatDurationDisplay(acc.totalWork),
		})
	}

	return problemSummary{
		JobsCount:                  len(p.Jobs),
		OperationsCount:            totalOps,
		MachinesCount:              len(p.Machines),
		MachineTypesCount:          len(byMachine),
		TotalProcessingTimeSeconds: totalWork.Seconds(),
		TotalProcessingTimeDisplay: formatDurationDisplay(totalWork),
		ByMachineType:              byMachine,
		ByJobName:                  byJob,
	}
}
