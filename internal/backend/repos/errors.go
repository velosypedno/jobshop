package repos

import (
	"errors"

	"github.com/lib/pq"
)

const pqForeignKeyViolationCode = "23503"

func IsForeignKeyViolation(err error) bool {
	var pqErr *pq.Error
	return errors.As(err, &pqErr) && pqErr.Code == pqForeignKeyViolationCode
}
