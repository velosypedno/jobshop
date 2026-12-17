package registry

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var (
	subtypePattern = regexp.MustCompile(`^[a-z][a-z0-9_]*$`)
	versionPattern = regexp.MustCompile(`^(\d{4})\.(\d{2})\.(\d{2})\.([1-9]\d*)$`)
)

func ValidateSubtype(subtype string) error {
	if !subtypePattern.MatchString(subtype) {
		return fmt.Errorf("%w: subtype %q must be non-empty lowercase snake_case", ErrInvalidBuilderDefinition, subtype)
	}
	return nil
}

func ValidateVersion(version string) error {
	matches := versionPattern.FindStringSubmatch(version)
	if matches == nil {
		return fmt.Errorf("%w: version %q must match YYYY.MM.DD.N (e.g. 2026.12.17.1)", ErrInvalidBuilderDefinition, version)
	}
	dateStr := strings.Join(matches[1:4], "-")
	if _, err := time.Parse("2006-01-02", dateStr); err != nil {
		return fmt.Errorf("%w: version %q contains invalid calendar date: %v", ErrInvalidBuilderDefinition, version, err)
	}
	return nil
}

func versionNewerThan(a, b string) bool {
	ma := versionPattern.FindStringSubmatch(a)
	mb := versionPattern.FindStringSubmatch(b)
	if ma == nil || mb == nil {
		return a > b
	}
	dateA := ma[1] + "." + ma[2] + "." + ma[3]
	dateB := mb[1] + "." + mb[2] + "." + mb[3]
	if dateA != dateB {
		return dateA > dateB
	}
	revA, _ := strconv.Atoi(ma[4])
	revB, _ := strconv.Atoi(mb[4])
	return revA > revB
}
