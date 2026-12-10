package com.fortico.ronde_security.dtos.alerts;

import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.NotBlank;

public record ResolveAlertRequest(
        @NotBlank @Size(max = 2000) String comment) {
}
